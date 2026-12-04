// Dados da tela do computador: o que acontece "por trás" da jornada que o avaliador faz no celular.

import type { Ctx } from './contexto';
import { lerCaos } from '../caos';
import { precisaProcessarEmissao, type Pedido } from './pedidos';
import { processarEmissao } from './emissao';
import { avancarLiquidacao, precisaAvancarLiquidacao } from './liquidacao';
import { liquidacaoConfigurada } from '../rede/liquidacao';
import { recuperacaoDisponivel } from '../rede/recuperacao';
import { config, EXPLORADOR_BASE_SEPOLIA } from '../config';

export async function painelDaSessao(ctx: Ctx, sessao: string) {
  const [pedidos, eventos, entregas, resgates, caos] = await Promise.all([
    ctx.db.query<Pedido>('SELECT * FROM pedidos WHERE sessao_demo = $1 ORDER BY criado_em DESC LIMIT 5', [sessao]),
    ctx.db.query<{ id: string; pedido_id: string | null; resgate_id: string | null; tipo: string; de_estado: string | null; para_estado: string | null; detalhe: unknown; criado_em: Date }>(
      'SELECT id::text, pedido_id, resgate_id, tipo, de_estado, para_estado, detalhe, criado_em FROM eventos WHERE sessao_demo = $1 ORDER BY id DESC LIMIT 80',
      [sessao],
    ),
    ctx.db.query('SELECT id::text, txid, end_to_end_id, resultado, status_http, detalhe, recebido_em FROM entregas_webhook WHERE sessao_demo = $1 ORDER BY id DESC LIMIT 30', [sessao]),
    ctx.db.query('SELECT id, codigo, estado, cotas_micro::text, valor_estimado_centavos, tx_hash, criado_em FROM resgates WHERE sessao_demo = $1 ORDER BY criado_em DESC LIMIT 5', [sessao]),
    lerCaos(ctx.db, sessao),
  ]);
  // A tela do computador também move a reconciliação (não depende só do celular).
  for (const p of pedidos) if (precisaProcessarEmissao(p)) ctx.agendar(() => processarEmissao(ctx, p.id));
  for (const p of pedidos) if (precisaAvancarLiquidacao(p)) ctx.agendar(() => avancarLiquidacao(ctx, p.id));
  const devolucoes = pedidos.length
    ? await ctx.db.query<{ pedido_id: string; id: string; estado: string; valor_centavos: number }>(
        'SELECT pedido_id, id, estado, valor_centavos FROM devolucoes WHERE pedido_id = ANY($1)',
        [pedidos.map((p) => p.id)],
      )
    : [];

  const auditoria = resgates.length
    ? await ctx.db.query('SELECT resgate_id, verificacao, aprovado, detalhe, criado_em FROM custodia_auditoria WHERE resgate_id = ANY($1) ORDER BY id', [
        resgates.map((r) => (r as { id: string }).id),
      ])
    : [];

  return {
    sessao,
    rede: ctx.rede.descricao,
    caos,
    pedidos: pedidos.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      estado: p.estado,
      valorCentavos: p.valor_centavos,
      cotasMicro: Number(p.cotas_micro),
      txid: p.txid,
      endToEndId: p.end_to_end_id,
      emissaoTx: p.emissao_tx,
      linkTransacao: p.emissao_tx ? ctx.rede.linkTransacao(p.emissao_tx) : null,
      tentativas: p.tentativas_emissao,
      erro: p.erro,
      criadoEm: p.criado_em,
      inicio: p.inicio_jornada_cliente ?? p.criado_em,
      concluidoEm: p.concluido_em,
      saldo: p.saldo,
      atestada: !!p.termos_liquidacao,
      devolucao: devolucoes.find((d) => d.pedido_id === p.id) ?? null,
    })),
    eventos,
    entregas,
    resgates,
    auditoria,
  };
}

/** Placar geral: a prova, com números, de que a jornada cabe em 60 segundos e nunca duplica. */
export async function placar(ctx: Ctx) {
  const [tempos] = await ctx.db.query<{ n: string; mediana: number | null; p90: number | null; abaixo60: string; total: string }>(
    `WITH d AS (
       SELECT EXTRACT(EPOCH FROM (concluido_em - COALESCE(inicio_jornada_cliente, criado_em))) AS s
       FROM pedidos WHERE estado = 'CONCLUIDO' AND concluido_em IS NOT NULL
     )
     SELECT COUNT(*)::text AS n,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY s) AS mediana,
            percentile_cont(0.9) WITHIN GROUP (ORDER BY s) AS p90,
            COUNT(*) FILTER (WHERE s <= 60)::text AS abaixo60,
            (SELECT COUNT(*) FROM pedidos)::text AS total
     FROM d`,
  );
  const [defesas] = await ctx.db.query<{
    repetidos: string;
    forjados: string;
    divergentes: string;
    vencidos: string;
    reconciliadas: string;
    falhas: string;
    repasses: string;
    devolucoes_concluidas: string;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM entregas_webhook WHERE resultado = 'repetido')::text AS repetidos,
       (SELECT COUNT(*) FROM entregas_webhook WHERE resultado = 'assinatura_invalida')::text AS forjados,
       (SELECT COUNT(*) FROM pedidos WHERE estado = 'VALOR_DIVERGENTE')::text AS divergentes,
       (SELECT COUNT(*) FROM pedidos WHERE estado = 'EXPIRADO')::text AS vencidos,
       (SELECT COUNT(*) FROM eventos WHERE tipo = 'transicao' AND para_estado = 'CONCLUIDO'
          AND detalhe->>'via' IN ('reconciliacao', 'recusa_duplicada_reconciliada'))::text AS reconciliadas,
       (SELECT COUNT(*) FROM pedidos WHERE estado = 'FALHA_EMISSAO')::text AS falhas,
       (SELECT COUNT(*) FROM pedidos WHERE saldo = 'LIBERADO_AO_EMISSOR')::text AS repasses,
       (SELECT COUNT(*) FROM devolucoes WHERE estado = 'CONCLUIDA')::text AS devolucoes_concluidas`,
  );
  const [duplicadas] = await ctx.db.query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM (
       SELECT pedido_id FROM eventos WHERE tipo = 'transicao' AND para_estado = 'CONCLUIDO' GROUP BY pedido_id HAVING COUNT(*) > 1
     ) x`,
  );
  return {
    jornadasConcluidas: Number(tempos.n),
    pedidosCriados: Number(tempos.total),
    medianaSegundos: tempos.mediana,
    p90Segundos: tempos.p90,
    abaixoDe60: Number(tempos.abaixo60),
    webhooksRepetidosBloqueados: Number(defesas.repetidos),
    webhooksForjadosBloqueados: Number(defesas.forjados),
    valoresDivergentesDevolvidos: Number(defesas.divergentes),
    cobrancasVencidas: Number(defesas.vencidos),
    emissoesReconciliadas: Number(defesas.reconciliadas),
    falhasDeEmissaoDevolvidas: Number(defesas.falhas),
    emissoesDuplicadas: Number(duplicadas.n),
    repassesLiberadosAposFinalizacao: Number(defesas.repasses),
    devolucoesConcluidas: Number(defesas.devolucoes_concluidas),
    rede: ctx.rede.descricao,
    modoRede: config.modoRede,
    bancoEfemero: ctx.db.efemero,
    // Endereço público do contrato, para o palco linkar direto no explorador. Na rede simulada
    // (CI e modo local) não existe contrato publicado, então vai nulo e o palco diz isso.
    contratoLink: ctx.rede.nome === 'base-sepolia' && config.cotaGlinaAddress ? `${EXPLORADOR_BASE_SEPOLIA}/address/${config.cotaGlinaAddress}` : null,
    // O que esta publicação consegue provar ao vivo. Sem o contrato v2 (ou sem as chaves), o palco
    // mostra a animação do roteiro em vez de fingir um teste ao vivo.
    capacidades: {
      liquidacaoAtomica: liquidacaoConfigurada() && (await ctx.rede.aceitaLiquidacao().catch(() => false)),
      recuperacao: recuperacaoDisponivel(),
    },
  };
}
