// "Banco Fictício": o lado do pagador e do PSP na simulação.
// Quando a pessoa toca em "Pagar", ele monta o evento no formato do webhook da API Pix,
// assina com HMAC e entrega por HTTP de verdade ao nosso endpoint /api/webhooks/pix —
// aplicando as falhas que estiverem ligadas no painel de caos.

import type { Ctx } from './contexto';
import { ErroNegocio } from './contexto';
import { lerCaos } from '../caos';
import { assinarWebhook, centavosParaPix, gerarEndToEndId, type CorpoWebhookPix } from '../pix';
import { config } from '../config';
import { registrarEvento } from '../estados';

export type Entrega = (corpo: string, assinatura: string) => Promise<{ status: number; corpo: unknown }>;

export type ResultadoPagamento = {
  pago: boolean;
  mensagem: string;
  /** O banco pagou, mas o aviso ao app foi recusado (assinatura falsa): o pedido continua aguardando. */
  avisoRecusado?: boolean;
  entregas: Array<{ descricao: string; status: number; resposta: unknown }>;
};

export async function pagarCobranca(ctx: Ctx, txid: string, entregar: Entrega): Promise<ResultadoPagamento> {
  const pedido = (
    await ctx.db.query<{ id: string; valor_centavos: number; sessao_demo: string | null; estado: string }>(
      'SELECT id, valor_centavos, sessao_demo, estado FROM pedidos WHERE txid = $1',
      [txid],
    )
  )[0];
  if (!pedido) throw new ErroNegocio('Cobrança não encontrada no banco fictício.', 404);
  const caos = await lerCaos(ctx.db, pedido.sessao_demo);

  if (caos.banco.recusarPagamento) {
    await registrarEvento(ctx.db, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'banco_recusou_pagamento' });
    return { pago: false, mensagem: 'O banco recusou o pagamento. Nenhum dinheiro saiu da conta.', entregas: [] };
  }

  const agora = new Date();
  const valor = pedido.valor_centavos + (caos.banco.valorDivergente ? 1 : 0);
  const evento = (e2e: string, horario: Date): CorpoWebhookPix => ({
    pix: [{ endToEndId: e2e, txid, valor: centavosParaPix(valor), horario: horario.toISOString(), infoPagador: 'Pagamento DEMO' }],
  });
  const e2e = gerarEndToEndId(agora);
  const corpo = JSON.stringify(evento(e2e, agora));
  const assinar = (c: string) => (caos.banco.assinaturaInvalida ? assinarWebhook(c, 'segredo-errado-de-um-golpista') : assinarWebhook(c, config.segredoWebhook));

  await registrarEvento(ctx.db, {
    pedidoId: pedido.id,
    sessao: pedido.sessao_demo,
    tipo: 'banco_pagou',
    detalhe: { endToEndId: e2e, valor, caos: Object.entries(caos.banco).filter(([, v]) => v).map(([k]) => k) },
  });

  const entregas: ResultadoPagamento['entregas'] = [];
  const enviar = async (descricao: string, c: string) => {
    const r = await entregar(c, assinar(c));
    entregas.push({ descricao, status: r.status, resposta: r.corpo });
  };

  if (caos.banco.duplicarWebhook) {
    // Duas entregas idênticas, ao mesmo tempo (o PSP reenviou antes de receber o 200).
    await Promise.all([enviar('entrega 1 (simultânea)', corpo), enviar('entrega 2 (simultânea, idêntica)', corpo)]);
  } else if (caos.banco.foraDeOrdem) {
    // O reenvio, com carimbo de entrega mais novo, chega ANTES do original.
    const reenvio = JSON.stringify(evento(e2e, new Date(agora.getTime() + 1500)));
    await enviar('reenvio (chegou primeiro)', reenvio);
    await new Promise((r) => setTimeout(r, 300));
    await enviar('original (chegou depois)', corpo);
  } else {
    await enviar('entrega única', corpo);
  }

  const aceito = entregas.some((e) => e.status === 200);
  // Aviso falso (assinatura errada): o webhook não toca o pedido, mas fica no registro que ele foi barrado.
  if (!aceito) await registrarEvento(ctx.db, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'aviso_recusado', detalhe: { entregas: entregas.map((e) => e.status) } });
  return {
    pago: true,
    mensagem: aceito ? 'Pix enviado.' : 'Pix enviado, mas o aviso ao app foi recusado.',
    avisoRecusado: !aceito,
    entregas,
  };
}

/** Entrega por HTTP real ao endpoint de webhook (usado pela rota do banco fictício). */
export function entregaHttp(urlWebhook: string): Entrega {
  return async (corpo, assinatura) => {
    const r = await fetch(urlWebhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pix-assinatura': assinatura },
      body: corpo,
    });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
}
