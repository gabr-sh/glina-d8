// Emissão das cotas depois do Pix confirmado.
//
// Garantias (cada uma tem teste):
// 1. Reivindicação atômica: só um processo por vez move PAGO → EMITINDO (UPDATE ... WHERE estado).
// 2. Reconciliação antes de emitir: se a rede já tem a emissão deste pagamento, só registramos.
// 3. O hash é salvo ANTES de esperar a confirmação (outbox): se o processo morrer, a próxima
//    tentativa encontra a transação em vez de emitir de novo.
// 4. O contrato recusa o mesmo pagamento duas vezes (última barreira, independente do banco).
// 5. Nenhuma falha vira sucesso silencioso: indisponível → EMISSAO_PENDENTE (retoma),
//    rejeitada → FALHA_EMISSAO com devolução simulada.

import type { Ctx } from './contexto';
import type { Pedido } from './pedidos';
import { transicionarPedido, registrarEvento } from '../estados';
import { comCaos, ErroJaEmitido, ErroRedeIndisponivel, ErroResultadoDesconhecido, ErroTransacaoRejeitada } from '../rede';
import { lerCaos } from '../caos';
import { gerarEndToEndId } from '../pix';
import type { Hex } from 'viem';

export async function processarEmissao(ctx: Ctx, pedidoId: string): Promise<string> {
  // 1. Reivindica (compare-and-set). Retomada só se a tentativa anterior estiver parada.
  const reivindicado = await ctx.db.tx(async (q) => {
    const r = await q.query<Pedido & { estado_anterior: string }>(
      `WITH antes AS (SELECT estado FROM pedidos WHERE id = $1 FOR UPDATE)
       UPDATE pedidos SET estado = 'EMITINDO', emissao_iniciada_em = now(), atualizado_em = now(),
              tentativas_emissao = tentativas_emissao + 1
       WHERE id = $1 AND (
         estado IN ('PAGO', 'EMISSAO_PENDENTE')
         OR (estado = 'EMITINDO' AND emissao_iniciada_em < now() - interval '45 seconds')
       )
       RETURNING pedidos.*, (SELECT estado FROM antes) AS estado_anterior`,
      [pedidoId],
    );
    const p = r[0];
    if (p) {
      await registrarEvento(q, {
        pedidoId,
        sessao: p.sessao_demo,
        tipo: 'transicao',
        de: p.estado_anterior,
        para: 'EMITINDO',
        detalhe: { tentativa: p.tentativas_emissao },
      });
    }
    return p ?? null;
  });
  if (!reivindicado) return 'ignorado';

  const caos = await lerCaos(ctx.db, reivindicado.sessao_demo);
  const rede = comCaos(ctx.rede, caos.rede, reivindicado.tentativas_emissao);
  const pagamentoId = reivindicado.pagamento_id_rede as Hex;
  const sessao = reivindicado.sessao_demo;

  const concluir = async (txHash: string, via: string) => {
    await transicionarPedido(ctx.db, pedidoId, 'EMITINDO', 'CONCLUIDO', { emissao_tx: txHash, concluido_em: new Date(), erro: null }, { via, txHash });
    return 'concluido';
  };

  try {
    // 2. Reconciliação primeiro.
    const existente = await rede.buscarEmissao(pagamentoId, reivindicado.emissao_tx);
    if (existente) return await concluir(existente.txHash, 'reconciliacao');

    // 3. Emite, salvando o hash assim que a transação sai.
    const { txHash } = await rede.emitir(
      { pagamentoId, para: (await enderecoDoUsuario(ctx, reivindicado.usuario_id)) as string, quantidade: BigInt(reivindicado.cotas_micro) },
      async (tx) => {
        await ctx.db.query('UPDATE pedidos SET emissao_tx = $2 WHERE id = $1', [pedidoId, tx]);
        await registrarEvento(ctx.db, { pedidoId, sessao, tipo: 'emissao_enviada', detalhe: { txHash: tx } });
      },
    );
    return await concluir(txHash, 'emissao');
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (e instanceof ErroJaEmitido) {
      // 4. O contrato recusou por já ter emitido: reconcilia e conclui sem emitir de novo.
      const existente = await ctx.rede.buscarEmissao(pagamentoId, reivindicado.emissao_tx).catch(() => null);
      if (existente) return await concluir(existente.txHash, 'recusa_duplicada_reconciliada');
    }
    if (e instanceof ErroTransacaoRejeitada) {
      const devolucao = gerarEndToEndId().replace(/^E/, 'D');
      await transicionarPedido(ctx.db, pedidoId, 'EMITINDO', 'FALHA_EMISSAO', { erro: msg, devolucao }, { erro: msg, devolucaoSimulada: devolucao });
      return 'falhou';
    }
    // 5. Indisponível ou resultado desconhecido: fica pendente; a próxima consulta reconcilia.
    const motivo = e instanceof ErroResultadoDesconhecido ? 'resultado_desconhecido' : e instanceof ErroRedeIndisponivel ? 'rede_indisponivel' : 'erro_inesperado';
    await transicionarPedido(ctx.db, pedidoId, 'EMITINDO', 'EMISSAO_PENDENTE', { erro: `${motivo}: ${msg}` }, { motivo, erro: msg });
    return 'pendente';
  }
}

async function enderecoDoUsuario(ctx: Ctx, usuarioId: string) {
  const r = await ctx.db.query<{ endereco: string }>('SELECT endereco FROM usuarios WHERE id = $1', [usuarioId]);
  return r[0].endereco;
}
