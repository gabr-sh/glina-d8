// Testes de integração do backend: banco Postgres real (PGlite) + rede simulada.
// Cada caso do guia oficial ("Como testar sua solução") tem um teste com o mesmo nome.

import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  novoCtx,
  novoInvestidor,
  pedidoComCobranca,
  entregaDireta,
  pagarCobranca,
  definirCaos,
  estado,
  emissoesNaRede,
} from './ajuda';
import { receberWebhookPix } from '@/lib/servicos/webhook';
import { processarEmissao } from '@/lib/servicos/emissao';
import { confirmarConsentimento, criarPedido, desistirDoPix, pixPendente } from '@/lib/servicos/pedidos';
import { assinarWebhook } from '@/lib/pix';
import { config } from '@/lib/config';
import { RedeSimulada, ErroRedeIndisponivel } from '@/lib/rede';

const corpoPix = (txid: string, e2e: string, valor: string) =>
  JSON.stringify({ pix: [{ endToEndId: e2e, txid, valor, horario: new Date().toISOString() }] });

describe('jornada feliz', () => {
  it('Pix confirmado → cotas emitidas → recibo, uma única emissão', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv);
    expect(pedido.estado).toBe('AGUARDANDO_PAGAMENTO');

    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    expect(r.entregas[0].status).toBe(200);
    await ctx.drenar();

    expect(await estado(ctx, pedido.id)).toBe('CONCLUIDO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('exemplo do guia: DEMO-PAG-001, R$ 100 → 10 cotas; o mesmo evento de novo não emite mais 10', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 'guia', (c) => (c.cenario = 'exemplo-guia'));
    const { pedido } = await pedidoComCobranca(ctx, inv, 10_000, 'guia');
    expect(Number(pedido.cotas_micro)).toBe(10_000_000);

    const corpo = corpoPix(pedido.txid!, 'DEMO-PAG-001', '100.00');
    const primeira = await receberWebhookPix(ctx, corpo, assinarWebhook(corpo, config.segredoWebhook));
    expect(primeira.corpo.resultados?.[0].resultado).toBe('processado');
    await ctx.drenar();

    const segunda = await receberWebhookPix(ctx, corpo, assinarWebhook(corpo, config.segredoWebhook));
    expect(segunda.status).toBe(200);
    expect(segunda.corpo.resultados?.[0]).toMatchObject({ resultado: 'repetido', estado: 'CONCLUIDO' });
    await ctx.drenar();
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('o texto assinado inclui a carência do resgate', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const criado = await criarPedido(ctx, { usuario: inv.usuario, valorCentavos: 100_000, sessao: null, inicioJornada: null });
    expect(criado.texto).toMatch(/a partir de 30 dias depois da compra \(nesta demonstração, /);
  });

  it('desistir do Pix encerra a cobrança na hora, e um Pix que chegue depois é devolvido', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv);
    expect((await pixPendente(ctx, inv.usuario))?.id).toBe(pedido.id);
    await desistirDoPix(ctx, { usuario: inv.usuario, pedidoId: pedido.id });
    expect(await estado(ctx, pedido.id)).toBe('EXPIRADO');
    expect(await pixPendente(ctx, inv.usuario)).toBeNull();
    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    expect(r.entregas[0].resposta).toMatchObject({ resultados: [{ resultado: 'vencido' }] });
    await ctx.drenar();
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
  });

  it('confirmar o consentimento duas vezes devolve a mesma cobrança', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const criado = await criarPedido(ctx, { usuario: inv.usuario, valorCentavos: 50_000, sessao: null, inicioJornada: null });
    const assinatura = await inv.assinar(criado.desafio.desafio);
    const a = await confirmarConsentimento(ctx, { usuario: inv.usuario, pedidoId: criado.id, desafioId: criado.desafio.id, assinatura });
    const b = await confirmarConsentimento(ctx, { usuario: inv.usuario, pedidoId: criado.id, desafioId: criado.desafio.id, assinatura });
    expect(b.txid).toBe(a.txid);
  });
});

describe('como testar (guia oficial)', () => {
  it('duas confirmações simultâneas → uma emissão e um recibo lógico', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.banco.duplicarWebhook = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    const resultados = r.entregas.map((e) => (e.resposta as { resultados: { resultado: string }[] }).resultados[0].resultado).sort();
    expect(resultados).toEqual(['processado', 'repetido']);
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('CONCLUIDO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('dez entregas simultâneas do mesmo evento + dez tentativas de emissão em paralelo → uma emissão', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv);
    const corpo = corpoPix(pedido.txid!, 'E99999999202612010000RAJADA00001', '1000.00');
    const sig = assinarWebhook(corpo, config.segredoWebhook);
    const respostas = await Promise.all(Array.from({ length: 10 }, () => receberWebhookPix(ctx, corpo, sig)));
    expect(respostas.filter((r) => r.corpo.resultados?.[0].resultado === 'processado')).toHaveLength(1);
    await Promise.all(Array.from({ length: 10 }, () => processarEmissao(ctx, pedido.id)));
    await ctx.drenar();
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
    expect(await estado(ctx, pedido.id)).toBe('CONCLUIDO');
  });

  it('repete o webhook depois de reiniciar o servidor → continua uma emissão', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'glina-pglite-'));
    const ctx1 = await novoCtx({ dir });
    const inv = await novoInvestidor(ctx1);
    const { pedido } = await pedidoComCobranca(ctx1, inv);
    const corpo = corpoPix(pedido.txid!, 'E99999999202612010000REINICIO001', '1000.00');
    await receberWebhookPix(ctx1, corpo, assinarWebhook(corpo, config.segredoWebhook));
    await ctx1.drenar();
    await ctx1.db.fechar(); // "desliga o servidor"

    const ctx2 = await novoCtx({ dir }); // "liga de novo": nada em memória sobrevive, só o banco
    const r = await receberWebhookPix(ctx2, corpo, assinarWebhook(corpo, config.segredoWebhook));
    expect(r.corpo.resultados?.[0]).toMatchObject({ resultado: 'repetido', estado: 'CONCLUIDO' });
    await ctx2.drenar();
    expect(await emissoesNaRede(ctx2, pedido.pagamento_id_rede!)).toBe(1);
    await ctx2.db.fechar();
  });

  it('webhook falso (assinatura inválida) → 401 e nada muda', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.banco.assinaturaInvalida = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    expect(r.entregas[0].status).toBe(401);
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('AGUARDANDO_PAGAMENTO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
  });

  it('pagamento vencido → EXPIRADO, Pix tardio devolvido, nenhuma cota', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv);
    await ctx.db.query("UPDATE pedidos SET cobranca_expira_em = now() - interval '1 second' WHERE id = $1", [pedido.id]);
    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    expect((r.entregas[0].resposta as { resultados: { resultado: string }[] }).resultados[0].resultado).toBe('vencido');
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('EXPIRADO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
  });

  it('valor incorreto → VALOR_DIVERGENTE com devolução, nenhuma cota', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.banco.valorDivergente = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('VALOR_DIVERGENTE');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
  });

  it('pagamento não confirmado (banco recusa) → continua aguardando, sem sucesso', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.banco.recusarPagamento = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    const r = await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    expect(r.pago).toBe(false);
    expect(await estado(ctx, pedido.id)).toBe('AGUARDANDO_PAGAMENTO');
  });

  it('rede indisponível → EMISSAO_PENDENTE; quando volta, conclui sem duplicar', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.rede.indisponivel = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('EMISSAO_PENDENTE');

    await definirCaos(ctx, 's', () => {}); // a rede volta
    expect(await processarEmissao(ctx, pedido.id)).toBe('concluido');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('emissão enviada e a rede caiu antes da resposta → reconcilia antes de tentar de novo', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.rede.quedaAposEnvio = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('EMISSAO_PENDENTE');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1); // a emissão chegou à rede

    expect(await processarEmissao(ctx, pedido.id)).toBe('concluido');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1); // e não foi repetida
    const via = await ctx.db.query<{ via: string }>(
      "SELECT detalhe->>'via' AS via FROM eventos WHERE pedido_id = $1 AND para_estado = 'CONCLUIDO'",
      [pedido.id],
    );
    expect(via[0].via).toBe('reconciliacao');
  });

  it('transação rejeitada → FALHA_EMISSAO com devolução, nunca sucesso silencioso', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.rede.rejeitar = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('FALHA_EMISSAO');
    const p = (await ctx.db.query<{ devolucao: string }>('SELECT devolucao FROM pedidos WHERE id = $1', [pedido.id]))[0];
    expect(p.devolucao).toMatch(/^D99999999/);
  });

  it('webhook fora de ordem (reenvio chega antes do original) → uma emissão', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    await definirCaos(ctx, 's', (c) => (c.banco.foraDeOrdem = true));
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, 's');
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('CONCLUIDO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('segundo Pix (outro endToEndId) para cobrança já paga → devolvido, sem novas cotas', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv);
    for (const e2e of ['E99999999202612010000PRIMEIRO001', 'E99999999202612010000SEGUNDO0001']) {
      const corpo = corpoPix(pedido.txid!, e2e, '1000.00');
      await receberWebhookPix(ctx, corpo, assinarWebhook(corpo, config.segredoWebhook));
      await ctx.drenar();
    }
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
    const ultimo = await ctx.db.query<{ resultado: string }>("SELECT resultado FROM pagamentos_pix WHERE end_to_end_id LIKE '%SEGUNDO%'");
    expect(ultimo[0].resultado).toBe('pagamento_extra');
  });

  it('cobrança desconhecida → registrada, sem efeito', async () => {
    const ctx = await novoCtx();
    const corpo = corpoPix('DEMOtxidquenaoexiste0000000000', 'E99999999202612010000DESCONHEC01', '10.00');
    const r = await receberWebhookPix(ctx, corpo, assinarWebhook(corpo, config.segredoWebhook));
    expect(r.corpo.resultados?.[0].resultado).toBe('cobranca_desconhecida');
  });

  it('assinatura de outra pessoa no consentimento → recusada', async () => {
    const ctx = await novoCtx();
    const dono = await novoInvestidor(ctx);
    const intruso = await novoInvestidor(ctx);
    const criado = await criarPedido(ctx, { usuario: dono.usuario, valorCentavos: 50_000, sessao: null, inicioJornada: null });
    await expect(
      confirmarConsentimento(ctx, {
        usuario: dono.usuario,
        pedidoId: criado.id,
        desafioId: criado.desafio.id,
        assinatura: await intruso.assinar(criado.desafio.desafio),
      }),
    ).rejects.toThrow(/confirmar que foi você/);
  });

  it('texto adulterado no consentimento → recusado, registrado e sem cobrança; o mesmo desafio não serve de novo', async () => {
    const ctx = await novoCtx();
    const dono = await novoInvestidor(ctx);
    const criado = await criarPedido(ctx, { usuario: dono.usuario, valorCentavos: 50_000, sessao: 'adult', inicioJornada: null });
    const d = criado.desafio.desafio;
    const adulterado = (d.slice(0, -1) + (d.endsWith('0') ? '1' : '0')) as typeof d;
    await expect(
      confirmarConsentimento(ctx, { usuario: dono.usuario, pedidoId: criado.id, desafioId: criado.desafio.id, assinatura: await dono.assinar(adulterado) }),
    ).rejects.toThrow(/confirmar que foi você/);
    // A recusa fica no registro (antes, a transação desfeita apagava o evento).
    const ev = await ctx.db.query<{ tipo: string }>('SELECT tipo FROM eventos WHERE pedido_id = $1', [criado.id]);
    expect(ev.map((e) => e.tipo)).toContain('assinatura_recusada');
    const p = (await ctx.db.query<{ estado: string; txid: string | null }>('SELECT estado, txid FROM pedidos WHERE id = $1', [criado.id]))[0];
    expect(p).toMatchObject({ estado: 'AGUARDANDO_CONSENTIMENTO', txid: null });
    // Desafio consumido: nem a assinatura certa reaproveita o mesmo desafio.
    await expect(
      confirmarConsentimento(ctx, { usuario: dono.usuario, pedidoId: criado.id, desafioId: criado.desafio.id, assinatura: await dono.assinar(d) }),
    ).rejects.toThrow(/expirou/);
  });

  it('a rede de verdade também recusa: o contrato simulado barra o mesmo pagamento', async () => {
    const ctx = await novoCtx();
    const rede = new RedeSimulada(ctx.db, 0);
    const p = { pagamentoId: '0x01' as const, para: '0x000000000000000000000000000000000000dEaD', quantidade: 1n };
    await rede.emitir(p, async () => {});
    await expect(rede.emitir(p, async () => {})).rejects.toThrow('PagamentoJaProcessado');
    expect(ErroRedeIndisponivel).toBeDefined();
  });
});
