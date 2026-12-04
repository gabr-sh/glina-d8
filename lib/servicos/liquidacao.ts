// Glina Settlement Coordinator.
//
// A ideia central: o dinheiro do Pix NÃO fica disponível para a Glina antes de as cotas estarem
// comprovadamente entregues. Pix e Base são sistemas diferentes (não existe transação atômica
// entre os dois); por isso a proteção é: atomicidade DENTRO da rede (liquidarPedido aprova e emite
// numa única transação) + saldo segregado + compensação rastreada fora dela.
//
//   PAGO ──────────► saldo SEGREGADO (fica no PSP, fora do caixa da Glina)
//   CONCLUIDO ─────► saldo AGUARDANDO_FINALIZACAO (cotas emitidas; bloco ainda pode mudar)
//   bloco final ───► saldo LIBERADO_AO_EMISSOR (repasse)
//   falha definitiva ► devolução SOLICITADA → PENDENTE (no PSP) → CONCLUIDA  ⇒ saldo DEVOLVIDO
//
// Regras:
// - A atestação de pagamento só é assinada se o Pix estiver no livro de pagamentos conferidos,
//   com o mesmo txid, o mesmo EndToEndId e o valor exato. A de compliance, só com o KYC aprovado.
// - Os termos assinados (pedido, conta, quantidade, preço, validade) são reaproveitados em toda
//   nova tentativa: nunca se cria uma emissão nova para contornar uma resposta desconhecida.
// - Pedir uma devolução não é devolver: ela tem identificador próprio, uma por Pix original,
//   nunca acima do valor recebido, e só vale como devolvida quando o PSP confirma.

import type { Consulta } from '../db';
import type { Ctx } from './contexto';
import type { Pedido } from './pedidos';
import { registrarEvento } from '../estados';
import { gerarEndToEndId } from '../pix';
import { config } from '../config';
import { idDeRede } from '../rede';
import {
  atestarElegibilidade,
  atestarPagamento,
  enderecoAtestador,
  enderecoCompliance,
  liquidacaoConfigurada,
  termosDeJson,
  termosParaJson,
  type LiquidacaoAssinada,
  type TermosJson,
} from '../rede/liquidacao';
import type { Address, Hex } from 'viem';

export const ESTADOS_SALDO = ['SEGREGADO', 'AGUARDANDO_FINALIZACAO', 'LIBERADO_AO_EMISSOR', 'EM_DEVOLUCAO', 'DEVOLVIDO'] as const;
export type EstadoSaldo = (typeof ESTADOS_SALDO)[number];
export const ESTADOS_DEVOLUCAO = ['SOLICITADA', 'PENDENTE', 'CONCLUIDA', 'FALHOU'] as const;
export type EstadoDevolucao = (typeof ESTADOS_DEVOLUCAO)[number];

const VALIDADE_ATESTACAO_SEGUNDOS = 15 * 60;

type Guardado = TermosJson & { assinaturaCompliance: Hex; assinaturaPagamento: Hex };

export class AtestacaoRecusada extends Error {}

/**
 * Prepara (ou reaproveita) a liquidação atestada de um pedido pago.
 * Devolve null quando a rede ainda não aceita a liquidação v2 (contrato v1 publicado ou chaves
 * ausentes): aí a emissão segue o caminho antigo, que continua seguro (idempotente no contrato).
 */
export async function prepararLiquidacao(ctx: Ctx, pedido: Pedido, investidor: Address): Promise<LiquidacaoAssinada | null> {
  if (!liquidacaoConfigurada() || !(await ctx.rede.aceitaLiquidacao())) return null;

  const guardado = pedido.termos_liquidacao as Guardado | null;
  const agora = Math.floor(Date.now() / 1000);
  if (guardado && Number(guardado.expiracao) > agora + 60) {
    return { termos: termosDeJson(guardado), assinaturaCompliance: guardado.assinaturaCompliance, assinaturaPagamento: guardado.assinaturaPagamento };
  }

  // Compliance: KYC (fictício) aprovado.
  const usuario = (await ctx.db.query<{ kyc_aprovado: boolean }>('SELECT kyc_aprovado FROM usuarios WHERE id = $1', [pedido.usuario_id]))[0];
  if (!usuario?.kyc_aprovado) throw new AtestacaoRecusada('compliance: cadastro não aprovado');
  // Pagamento: o Pix conferido existe, com o txid, o EndToEndId e o valor exatos deste pedido.
  const pix = (
    await ctx.db.query<{ valor_centavos: number }>(
      `SELECT valor_centavos FROM pagamentos_pix WHERE end_to_end_id = $1 AND txid = $2 AND resultado = 'processado'`,
      [pedido.end_to_end_id, pedido.txid],
    )
  )[0];
  if (!pix || pix.valor_centavos !== pedido.valor_centavos) throw new AtestacaoRecusada('pagamento: Pix não conferido para este pedido');

  const termos = {
    pedidoId: idDeRede('pedido:' + pedido.id),
    investidor,
    quantidade: BigInt(pedido.cotas_micro),
    valorCotaCentavos: BigInt(await ctx.rede.valorCotaCentavos()),
    pagamentoRef: pedido.pagamento_id_rede as Hex,
    expiracao: BigInt(agora + VALIDADE_ATESTACAO_SEGUNDOS),
  };
  const assinaturaCompliance = await atestarElegibilidade(termos);
  const assinaturaPagamento = await atestarPagamento(termos);
  const json: Guardado = { ...termosParaJson(termos), assinaturaCompliance, assinaturaPagamento };
  await ctx.db.query('UPDATE pedidos SET termos_liquidacao = $2 WHERE id = $1', [pedido.id, JSON.stringify(json)]);
  await registrarEvento(ctx.db, {
    pedidoId: pedido.id,
    sessao: pedido.sessao_demo,
    tipo: 'liquidacao_atestada',
    detalhe: { compliance: enderecoCompliance(), atestador: enderecoAtestador(), expiracao: Number(termos.expiracao), renovada: !!guardado },
  });
  return { termos, assinaturaCompliance, assinaturaPagamento };
}

/** Pede a devolução de um Pix recebido. Idempotente: o mesmo Pix original nunca é devolvido duas vezes. */
export async function solicitarDevolucao(
  q: Consulta,
  d: { pedidoId: string | null; sessao: string | null; endToEndOriginal: string; motivo: string },
): Promise<string> {
  const original = (await q.query<{ valor_centavos: number }>('SELECT valor_centavos FROM pagamentos_pix WHERE end_to_end_id = $1', [d.endToEndOriginal]))[0];
  if (!original) throw new Error(`devolução sem Pix original conhecido: ${d.endToEndOriginal}`);
  const id = gerarEndToEndId().replace(/^E/, 'D');
  const ins = await q.query<{ id: string }>(
    `INSERT INTO devolucoes (id, end_to_end_original, pedido_id, sessao_demo, valor_centavos, valor_original_centavos, motivo, estado)
     VALUES ($1, $2, $3, $4, $5, $5, $6, 'SOLICITADA') ON CONFLICT (end_to_end_original) DO NOTHING RETURNING id`,
    [id, d.endToEndOriginal, d.pedidoId, d.sessao, original.valor_centavos, d.motivo],
  );
  const efetivo = ins[0]?.id ?? (await q.query<{ id: string }>('SELECT id FROM devolucoes WHERE end_to_end_original = $1', [d.endToEndOriginal]))[0].id;
  if (ins[0]) {
    await registrarEvento(q, {
      pedidoId: d.pedidoId,
      sessao: d.sessao,
      tipo: 'devolucao_solicitada',
      detalhe: { devolucao: efetivo, endToEndOriginal: d.endToEndOriginal, valor: original.valor_centavos, motivo: d.motivo },
    });
    if (d.pedidoId) {
      await q.query(`UPDATE pedidos SET devolucao = COALESCE(devolucao, $2), saldo = 'EM_DEVOLUCAO', saldo_atualizado_em = now() WHERE id = $1`, [
        d.pedidoId,
        efetivo,
      ]);
    }
  }
  return efetivo;
}

/**
 * Avança o que depende do tempo ou de terceiros: o repasse (depois da finalização do bloco) e as
 * devoluções (PSP simulado). Chamado nas consultas de status; seguro para rodar em paralelo.
 */
export async function avancarLiquidacao(ctx: Ctx, pedidoId: string) {
  const p = (await ctx.db.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [pedidoId]))[0];
  if (!p) return;

  // Devoluções: SOLICITADA → PENDENTE (enviada ao PSP) → CONCLUIDA (PSP confirmou a liquidação).
  const devs = await ctx.db.query<{ id: string; estado: EstadoDevolucao; idade: number }>(
    `SELECT id, estado, EXTRACT(EPOCH FROM (now() - COALESCE(enviada_em, solicitada_em)))::float AS idade
     FROM devolucoes WHERE pedido_id = $1 AND estado IN ('SOLICITADA', 'PENDENTE')`,
    [pedidoId],
  );
  for (const d of devs) {
    if (d.estado === 'SOLICITADA') {
      const r = await ctx.db.query(`UPDATE devolucoes SET estado = 'PENDENTE', enviada_em = now() WHERE id = $1 AND estado = 'SOLICITADA' RETURNING id`, [d.id]);
      if (r.length) await registrarEvento(ctx.db, { pedidoId, sessao: p.sessao_demo, tipo: 'devolucao_enviada_ao_psp', detalhe: { devolucao: d.id } });
    } else if (Number(d.idade) >= config.devolucaoSimuladaSegundos) {
      const r = await ctx.db.query(`UPDATE devolucoes SET estado = 'CONCLUIDA', concluida_em = now() WHERE id = $1 AND estado = 'PENDENTE' RETURNING id`, [d.id]);
      if (r.length) {
        await ctx.db.query(`UPDATE pedidos SET saldo = 'DEVOLVIDO', saldo_atualizado_em = now() WHERE id = $1`, [pedidoId]);
        await registrarEvento(ctx.db, { pedidoId, sessao: p.sessao_demo, tipo: 'devolucao_concluida', detalhe: { devolucao: d.id } });
      }
    }
  }

  // Repasse: só depois de a emissão estar num bloco finalizado.
  if (p.estado === 'CONCLUIDO' && p.saldo === 'AGUARDANDO_FINALIZACAO' && p.emissao_tx) {
    let final = false;
    try {
      final = await ctx.rede.finalizada(p.emissao_tx);
    } catch {
      return; // rede fora: tenta na próxima consulta; o dinheiro continua segregado
    }
    if (!final) return;
    const r = await ctx.db.query(
      `UPDATE pedidos SET saldo = 'LIBERADO_AO_EMISSOR', saldo_atualizado_em = now() WHERE id = $1 AND saldo = 'AGUARDANDO_FINALIZACAO' RETURNING id`,
      [pedidoId],
    );
    if (r.length) await registrarEvento(ctx.db, { pedidoId, sessao: p.sessao_demo, tipo: 'repasse_liberado', detalhe: { txHash: p.emissao_tx } });
  }
}

export function precisaAvancarLiquidacao(p: Pedido) {
  return (p.estado === 'CONCLUIDO' && p.saldo === 'AGUARDANDO_FINALIZACAO') || p.saldo === 'EM_DEVOLUCAO';
}

/** Situação do dinheiro e da devolução, para a tela e a auditoria. */
export async function situacaoLiquidacao(q: Consulta, pedidoId: string) {
  const p = (await q.query<{ saldo: EstadoSaldo | null; termos_liquidacao: Guardado | null }>('SELECT saldo, termos_liquidacao FROM pedidos WHERE id = $1', [pedidoId]))[0];
  const dev = (
    await q.query<{ id: string; estado: EstadoDevolucao; valor_centavos: number; end_to_end_original: string }>(
      'SELECT id, estado, valor_centavos, end_to_end_original FROM devolucoes WHERE pedido_id = $1 ORDER BY solicitada_em LIMIT 1',
      [pedidoId],
    )
  )[0];
  return {
    saldo: p?.saldo ?? null,
    atestada: !!p?.termos_liquidacao,
    devolucao: dev ? { id: dev.id, estado: dev.estado, valorCentavos: dev.valor_centavos, endToEndOriginal: dev.end_to_end_original } : null,
  };
}
