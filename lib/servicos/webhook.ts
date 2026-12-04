// Recebimento do webhook Pix. Responde na hora; a emissão roda depois da resposta.
//
// Ordem das defesas:
//  1. Autenticação (HMAC + janela de tempo) — webhook falso nunca toca o estado.
//  2. Idempotência durável: endToEndId é PRIMARY KEY em pagamentos_pix. O mesmo evento,
//     repetido, em paralelo ou depois de reiniciar o servidor, devolve o estado já registrado.
//  3. Trava por cobrança (pg_advisory_xact_lock) + SELECT ... FOR UPDATE: dois pagamentos
//     diferentes para o mesmo txid nunca são processados ao mesmo tempo.
//  4. Validação de negócio: cobrança inexistente, vencida, valor divergente, já paga.
//     Cada caso tem resultado próprio — nenhum vira sucesso silencioso.

import type { Ctx } from './contexto';
import type { Pedido } from './pedidos';
import { expirarSeVencido } from './pedidos';
import { processarEmissao } from './emissao';
import { transicionarPedido, registrarEvento } from '../estados';
import { verificarAssinaturaWebhook, pixParaCentavos, type CorpoWebhookPix } from '../pix';
import { solicitarDevolucao } from './liquidacao';
import { config } from '../config';

export type ResultadoPix =
  | 'processado'
  | 'repetido'
  | 'cobranca_desconhecida'
  | 'vencido'
  | 'valor_divergente'
  | 'pagamento_extra'
  | 'formato_invalido';

export type RespostaWebhook = {
  status: number;
  corpo: { resultados?: Array<{ endToEndId: string; txid: string; resultado: ResultadoPix; estado?: string }>; erro?: string };
};

export async function receberWebhookPix(ctx: Ctx, corpoBruto: string, cabecalhoAssinatura: string | null): Promise<RespostaWebhook> {
  const assinatura = verificarAssinaturaWebhook(corpoBruto, cabecalhoAssinatura, config.segredoWebhook);
  let corpo: CorpoWebhookPix | null = null;
  try {
    corpo = JSON.parse(corpoBruto) as CorpoWebhookPix;
  } catch {
    /* tratado abaixo */
  }
  const primeiro = corpo?.pix?.[0];
  const sessao = primeiro?.txid ? await sessaoDoTxid(ctx, primeiro.txid) : null;

  if (!assinatura.ok) {
    await logEntrega(ctx, sessao, primeiro?.txid, primeiro?.endToEndId, 'assinatura_invalida', 401, assinatura.motivo);
    return { status: 401, corpo: { erro: 'assinatura inválida' } };
  }
  if (!corpo || !Array.isArray(corpo.pix) || corpo.pix.length === 0) {
    await logEntrega(ctx, sessao, null, null, 'formato_invalido', 400, 'corpo sem pix[]');
    return { status: 400, corpo: { erro: 'formato inválido' } };
  }

  const resultados: ResultadoInterno[] = [];
  for (const pix of corpo.pix) {
    const r = await processarPix(ctx, pix);
    resultados.push(r);
    await logEntrega(ctx, sessao, pix.txid, pix.endToEndId, r.resultado, 200, r.estado ?? null);
    if (r.resultado === 'processado' && r.pedidoId) {
      const id = r.pedidoId;
      ctx.agendar(() => processarEmissao(ctx, id));
    }
  }
  return { status: 200, corpo: { resultados: resultados.map((r) => ({ endToEndId: r.endToEndId, txid: r.txid, resultado: r.resultado, estado: r.estado })) } };
}

type ResultadoInterno = { endToEndId: string; txid: string; resultado: ResultadoPix; estado?: string; pedidoId: string | null };

async function processarPix(ctx: Ctx, pix: CorpoWebhookPix['pix'][number]): Promise<ResultadoInterno> {
  const base = { endToEndId: pix.endToEndId, txid: pix.txid };
  let valorCentavos: number;
  try {
    if (!pix.endToEndId || !pix.txid || !pix.horario) throw new Error('campos ausentes');
    valorCentavos = pixParaCentavos(pix.valor);
  } catch {
    return { ...base, resultado: 'formato_invalido' as const, pedidoId: null };
  }

  return ctx.db.tx<ResultadoInterno>(async (q) => {
    // 2. Idempotência: se o endToEndId já existe, devolve o que foi registrado.
    const anterior = await q.query<{ resultado: ResultadoPix }>('SELECT resultado FROM pagamentos_pix WHERE end_to_end_id = $1', [pix.endToEndId]);
    if (anterior[0]) {
      const estado = (await q.query<{ estado: string }>('SELECT estado FROM pedidos WHERE txid = $1', [pix.txid]))[0]?.estado;
      const pedido = (await q.query<{ id: string; sessao_demo: string }>('SELECT id, sessao_demo FROM pedidos WHERE txid = $1', [pix.txid]))[0];
      if (pedido) await registrarEvento(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'webhook_repetido_ignorado', detalhe: { endToEndId: pix.endToEndId, original: anterior[0].resultado } });
      return { ...base, resultado: 'repetido' as const, estado, pedidoId: null };
    }

    // 3. Trava por cobrança.
    await q.query('SELECT pg_advisory_xact_lock(hashtext($1))', [pix.txid]);
    const pedido = (await q.query<Pedido>('SELECT * FROM pedidos WHERE txid = $1 FOR UPDATE', [pix.txid]))[0];

    const registrar = async (resultado: ResultadoPix) => {
      // ON CONFLICT cobre a corrida entre dois processos com o mesmo endToEndId.
      const ins = await q.query(
        `INSERT INTO pagamentos_pix (end_to_end_id, txid, valor_centavos, horario, resultado)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (end_to_end_id) DO NOTHING RETURNING end_to_end_id`,
        [pix.endToEndId, pix.txid, valorCentavos, new Date(pix.horario), resultado],
      );
      return ins.length > 0;
    };

    if (!pedido) {
      // Dinheiro sem cobrança conhecida: registrado e devolvido ao pagador (rastreado).
      if (await registrar('cobranca_desconhecida')) {
        await solicitarDevolucao(q, { pedidoId: null, sessao: null, endToEndOriginal: pix.endToEndId, motivo: 'cobranca_desconhecida' });
      }
      return { ...base, resultado: 'cobranca_desconhecida' as const, pedidoId: null };
    }

    if (pedido.estado === 'AGUARDANDO_PAGAMENTO' && (await expirarSeVencido(q, pedido))) {
      pedido.estado = 'EXPIRADO';
    }

    // 4. Validações de negócio.
    if (pedido.estado === 'EXPIRADO') {
      if (!(await registrar('vencido'))) return { ...base, resultado: 'repetido' as const, estado: pedido.estado, pedidoId: null };
      const devolucao = await solicitarDevolucao(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, endToEndOriginal: pix.endToEndId, motivo: 'pix_apos_vencimento' });
      await registrarEvento(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'pix_apos_vencimento_devolvido', detalhe: { endToEndId: pix.endToEndId, devolucao } });
      return { ...base, resultado: 'vencido' as const, estado: pedido.estado, pedidoId: null };
    }

    if (pedido.estado !== 'AGUARDANDO_PAGAMENTO') {
      // Já pago por outro endToEndId: é um segundo Pix para a mesma cobrança → devolução.
      if (!(await registrar('pagamento_extra'))) return { ...base, resultado: 'repetido' as const, estado: pedido.estado, pedidoId: null };
      const devolucao = await solicitarDevolucao(q, { pedidoId: null, sessao: pedido.sessao_demo, endToEndOriginal: pix.endToEndId, motivo: 'pix_extra' });
      await registrarEvento(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'pix_extra_devolvido', detalhe: { endToEndId: pix.endToEndId, devolucao } });
      return { ...base, resultado: 'pagamento_extra' as const, estado: pedido.estado, pedidoId: null };
    }

    if (valorCentavos !== pedido.valor_centavos) {
      if (!(await registrar('valor_divergente'))) return { ...base, resultado: 'repetido' as const, estado: pedido.estado, pedidoId: null };
      await transicionarPedido(
        q,
        pedido.id,
        'AGUARDANDO_PAGAMENTO',
        'VALOR_DIVERGENTE',
        { end_to_end_id: pix.endToEndId, erro: `esperado ${pedido.valor_centavos}, recebido ${valorCentavos}` },
        { esperado: pedido.valor_centavos, recebido: valorCentavos },
      );
      await solicitarDevolucao(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, endToEndOriginal: pix.endToEndId, motivo: 'valor_divergente' });
      return { ...base, resultado: 'valor_divergente' as const, estado: 'VALOR_DIVERGENTE', pedidoId: null };
    }

    if (!(await registrar('processado'))) return { ...base, resultado: 'repetido' as const, estado: pedido.estado, pedidoId: null };
    // Glina Settlement: o dinheiro entra em saldo segregado (não fica disponível para a Glina).
    await transicionarPedido(
      q,
      pedido.id,
      'AGUARDANDO_PAGAMENTO',
      'PAGO',
      { end_to_end_id: pix.endToEndId, pago_em: new Date(), saldo: 'SEGREGADO', saldo_atualizado_em: new Date() },
      { endToEndId: pix.endToEndId, horario: pix.horario, saldo: 'SEGREGADO' },
    );
    return { ...base, resultado: 'processado' as const, estado: 'PAGO', pedidoId: pedido.id };
  });
}

async function sessaoDoTxid(ctx: Ctx, txid: string) {
  const r = await ctx.db.query<{ sessao_demo: string | null }>('SELECT sessao_demo FROM pedidos WHERE txid = $1', [txid]);
  return r[0]?.sessao_demo ?? null;
}

async function logEntrega(
  ctx: Ctx,
  sessao: string | null,
  txid: string | null | undefined,
  e2e: string | null | undefined,
  resultado: string,
  status: number,
  detalhe: string | null,
) {
  await ctx.db.query(
    `INSERT INTO entregas_webhook (sessao_demo, txid, end_to_end_id, resultado, status_http, detalhe) VALUES ($1, $2, $3, $4, $5, $6)`,
    [sessao, txid ?? null, e2e ?? null, resultado, status, detalhe],
  );
}
