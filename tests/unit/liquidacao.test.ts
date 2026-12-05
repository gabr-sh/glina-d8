// Glina Settlement: saldo segregado, liquidação atestada, repasse só depois da finalização e
// devolução rastreada. Os nomes seguem a tabela "Para Settlement" da proposta.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { privateKeyToAccount } from 'viem/accounts';
import { novoCtx, novoInvestidor, pedidoComCobranca, entregaDireta, pagarCobranca, definirCaos, estado, emissoesNaRede, type CtxTeste } from './ajuda';
import { processarEmissao } from '@/lib/servicos/emissao';
import { avancarLiquidacao, solicitarDevolucao, situacaoLiquidacao } from '@/lib/servicos/liquidacao';
import { RedeSimulada, ErroTransacaoRejeitada, ErroRedeIndisponivel, ErroJaEmitido } from '@/lib/rede';
import { dominioLiquidacao, TIPOS_LIQUIDACAO, termosDeJson, type TermosJson } from '@/lib/rede/liquidacao';
import { CHAVES_DEMO } from '@/lib/config';
import type { Hex } from 'viem';

const amb = { ...process.env };
beforeAll(() => {
  process.env.FINALIZACAO_SIMULADA_SEGUNDOS = '0';
  process.env.DEVOLUCAO_SIMULADA_SEGUNDOS = '0';
});
afterAll(() => {
  process.env = amb;
});

const saldo = async (ctx: CtxTeste, id: string) => (await ctx.db.query<{ saldo: string }>('SELECT saldo FROM pedidos WHERE id = $1', [id]))[0].saldo;

async function pago(ctx: CtxTeste, sessao: string | null = null) {
  const inv = await novoInvestidor(ctx);
  const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, sessao);
  await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
  await ctx.drenar();
  return { inv, pedido };
}

describe('Glina Settlement', () => {
  it('Pix confirmado: dinheiro segregado → cotas emitidas → repasse só depois da finalização', async () => {
    const ctx = await novoCtx();
    const { pedido } = await pago(ctx);
    expect(await estado(ctx, pedido.id)).toBe('CONCLUIDO');
    expect(await saldo(ctx, pedido.id)).toBe('AGUARDANDO_FINALIZACAO');
    const eventos = await ctx.db.query<{ tipo: string; para_estado: string | null; detalhe: { saldo?: string } }>(
      'SELECT tipo, para_estado, detalhe FROM eventos WHERE pedido_id = $1 ORDER BY id',
      [pedido.id],
    );
    expect(eventos.find((e) => e.para_estado === 'PAGO')?.detalhe.saldo).toBe('SEGREGADO');
    expect(eventos.some((e) => e.tipo === 'liquidacao_atestada')).toBe(true);

    await avancarLiquidacao(ctx, pedido.id);
    expect(await saldo(ctx, pedido.id)).toBe('LIBERADO_AO_EMISSOR');
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toBeNull();
  });

  it('a liquidação leva as duas atestações e a rede confere: termos alterados, papel errado ou chave única → recusada', async () => {
    const ctx = await novoCtx();
    const { pedido } = await pago(ctx);
    const guardado = (await ctx.db.query<{ termos_liquidacao: TermosJson & { assinaturaCompliance: Hex; assinaturaPagamento: Hex } }>(
      'SELECT termos_liquidacao FROM pedidos WHERE id = $1',
      [pedido.id],
    ))[0].termos_liquidacao;
    const termos = termosDeJson(guardado);
    const rede = new RedeSimulada(ctx.db, 0);
    const nada = async () => {};
    const emitir = (t: typeof termos, c: Hex, p: Hex) =>
      rede.emitir({ pagamentoId: t.pagamentoRef, para: t.investidor, quantidade: t.quantidade, liquidacao: { termos: t, assinaturaCompliance: c, assinaturaPagamento: p } }, nada);

    // O mesmo pedido de novo: a rede recusa (nunca duas emissões).
    await expect(emitir(termos, guardado.assinaturaCompliance, guardado.assinaturaPagamento)).rejects.toBeInstanceOf(ErroJaEmitido);

    const outro = { ...termos, pedidoId: ('0x' + 'ab'.repeat(32)) as Hex, pagamentoRef: ('0x' + 'cd'.repeat(32)) as Hex };
    const assinar = (chave: string, t: typeof termos) =>
      privateKeyToAccount(chave as Hex).signTypedData({ domain: dominioLiquidacao(), types: TIPOS_LIQUIDACAO, primaryType: 'Liquidacao', message: t });
    // Termos alterados depois da assinatura (mais cotas): as assinaturas não batem.
    await expect(emitir({ ...outro, quantidade: outro.quantidade * 2n }, await assinar(CHAVES_DEMO.compliance, outro), await assinar(CHAVES_DEMO.atestador, outro))).rejects.toBeInstanceOf(
      ErroTransacaoRejeitada,
    );
    // O servidor (ou qualquer chave) assinando no lugar do atestador de pagamento: recusado.
    await expect(emitir(outro, await assinar(CHAVES_DEMO.compliance, outro), await assinar(CHAVES_DEMO.compliance, outro))).rejects.toThrow(/AtestacaoInvalida/);
    // Autorização vencida.
    const vencido = { ...outro, expiracao: 1n };
    await expect(emitir(vencido, await assinar(CHAVES_DEMO.compliance, vencido), await assinar(CHAVES_DEMO.atestador, vencido))).rejects.toThrow(/AutorizacaoExpirada/);
    expect(await emissoesNaRede(ctx, outro.pagamentoRef)).toBe(0);
  });

  it('Pix confirmado e rede indisponível: o dinheiro continua segregado, sem devolução precipitada', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 's', (c) => (c.rede.indisponivel = true));
    const { pedido } = await pago(ctx, 's');
    expect(await estado(ctx, pedido.id)).toBe('EMISSAO_PENDENTE');
    expect(await saldo(ctx, pedido.id)).toBe('SEGREGADO');
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toBeNull();
  });

  it('timeout depois do envio: reconcilia com os MESMOS termos antes de qualquer nova ação', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 's', (c) => (c.rede.quedaAposEnvio = true));
    const { pedido } = await pago(ctx, 's');
    expect(await estado(ctx, pedido.id)).toBe('EMISSAO_PENDENTE');
    const antes = (await ctx.db.query<{ t: { expiracao: string } }>('SELECT termos_liquidacao AS t FROM pedidos WHERE id = $1', [pedido.id]))[0].t;
    expect(await processarEmissao(ctx, pedido.id)).toBe('concluido');
    const depois = (await ctx.db.query<{ t: { expiracao: string } }>('SELECT termos_liquidacao AS t FROM pedidos WHERE id = $1', [pedido.id]))[0].t;
    expect(depois.expiracao).toBe(antes.expiracao); // mesma ordem, nunca uma emissão nova
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(1);
  });

  it('emissão concluída e repasse pendente (rede não confirma a finalização): sem devolução indevida', async () => {
    const ctx = await novoCtx();
    const { pedido } = await pago(ctx);
    ctx.rede.finalizada = async () => {
      throw new ErroRedeIndisponivel();
    };
    await avancarLiquidacao(ctx, pedido.id);
    expect(await saldo(ctx, pedido.id)).toBe('AGUARDANDO_FINALIZACAO');
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toBeNull();
  });

  it('emissão definitivamente rejeitada: devolução vinculada ao Pix original, pedida → no PSP → concluída', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 's', (c) => (c.rede.rejeitar = true));
    const { pedido } = await pago(ctx, 's');
    expect(await estado(ctx, pedido.id)).toBe('FALHA_EMISSAO');
    const e2e = (await ctx.db.query<{ end_to_end_id: string }>('SELECT end_to_end_id FROM pedidos WHERE id = $1', [pedido.id]))[0].end_to_end_id;

    let s = await situacaoLiquidacao(ctx.db, pedido.id);
    expect(s).toMatchObject({ saldo: 'EM_DEVOLUCAO', devolucao: { estado: 'SOLICITADA', valorCentavos: 100_000, endToEndOriginal: e2e } });
    await avancarLiquidacao(ctx, pedido.id);
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao?.estado).toBe('PENDENTE'); // pedir não é devolver
    await avancarLiquidacao(ctx, pedido.id);
    s = await situacaoLiquidacao(ctx.db, pedido.id);
    expect(s).toMatchObject({ saldo: 'DEVOLVIDO', devolucao: { estado: 'CONCLUIDA' } });
  });

  it('termos adulterados depois das atestações (quantidade dobrada): a rede recusa tudo e o Pix volta', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 't', (c) => (c.rede.adulterarTermos = true));
    const { pedido } = await pago(ctx, 't');
    expect(await estado(ctx, pedido.id)).toBe('FALHA_EMISSAO');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0); // nem aprovação, nem emissão
    const ev = await ctx.db.query<{ tipo: string; para_estado: string | null; detalhe: { erro?: string } }>(
      'SELECT tipo, para_estado, detalhe FROM eventos WHERE pedido_id = $1 ORDER BY id',
      [pedido.id],
    );
    expect(ev.some((e) => e.tipo === 'liquidacao_atestada')).toBe(true);
    expect(ev.some((e) => e.tipo === 'termos_adulterados')).toBe(true);
    expect(ev.find((e) => e.para_estado === 'FALHA_EMISSAO')?.detalhe.erro).toMatch(/AtestacaoInvalida/);
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toMatchObject({ estado: 'SOLICITADA', valorCentavos: 100_000 });
  });

  it('devolução duplicada: o mesmo Pix original só é devolvido uma vez, e nunca acima do valor recebido', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 's', (c) => (c.rede.rejeitar = true));
    const { pedido } = await pago(ctx, 's');
    const e2e = (await ctx.db.query<{ end_to_end_id: string }>('SELECT end_to_end_id FROM pedidos WHERE id = $1', [pedido.id]))[0].end_to_end_id;
    const primeira = (await situacaoLiquidacao(ctx.db, pedido.id)).devolucao!.id;
    const pedidos = await Promise.all(
      Array.from({ length: 5 }, () => ctx.db.tx((q) => solicitarDevolucao(q, { pedidoId: pedido.id, sessao: 's', endToEndOriginal: e2e, motivo: 'repetida' }))),
    );
    expect(new Set(pedidos)).toEqual(new Set([primeira]));
    expect(Number((await ctx.db.query<{ n: string }>('SELECT COUNT(*)::text n FROM devolucoes WHERE end_to_end_original = $1', [e2e]))[0].n)).toBe(1);
    await expect(
      ctx.db.query(
        `INSERT INTO devolucoes (id, end_to_end_original, valor_centavos, valor_original_centavos, motivo, estado) VALUES ('Dx', 'E-outro', 200, 100, 'teste', 'SOLICITADA')`,
      ),
    ).rejects.toThrow();
  });

  it('Pix com valor divergente: nenhuma emissão e devolução rastreada', async () => {
    const ctx = await novoCtx();
    await definirCaos(ctx, 's', (c) => (c.banco.valorDivergente = true));
    const { pedido } = await pago(ctx, 's');
    expect(await estado(ctx, pedido.id)).toBe('VALOR_DIVERGENTE');
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toMatchObject({ estado: 'SOLICITADA', valorCentavos: 100_001 });
  });

  it('atestação recusada (cadastro reprovado depois da cobrança): falha definitiva, um evento só e o Pix volta', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const { pedido } = await pedidoComCobranca(ctx, inv, 100_000, null);
    await ctx.db.query('UPDATE usuarios SET kyc_aprovado = false WHERE id = $1', [inv.usuario.id]);
    await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
    await ctx.drenar();
    expect(await estado(ctx, pedido.id)).toBe('FALHA_EMISSAO');

    // Consultas seguintes não tentam de novo nem repetem o evento.
    await processarEmissao(ctx, pedido.id);
    await processarEmissao(ctx, pedido.id);
    const recusas = await ctx.db.query<{ n: number }>(`SELECT COUNT(*)::int n FROM eventos WHERE pedido_id = $1 AND tipo = 'atestacao_recusada'`, [pedido.id]);
    expect(recusas[0].n).toBe(1);
    expect(await emissoesNaRede(ctx, pedido.pagamento_id_rede!)).toBe(0);
    expect((await situacaoLiquidacao(ctx.db, pedido.id)).devolucao).toMatchObject({ estado: 'SOLICITADA', valorCentavos: 100_000 });
  });
});
