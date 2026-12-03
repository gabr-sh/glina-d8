import { describe, it, expect } from 'vitest';
import { novoCtx, novoInvestidor, pedidoComCobranca, pagarCobranca, entregaDireta } from './ajuda';
import { iniciarResgate, autorizarResgate, verificarECustodiar, posicao } from '@/lib/servicos/resgates';
import { idDeRede } from '@/lib/rede';
import type { Hex } from 'viem';

async function investidorComCotas() {
  const ctx = await novoCtx();
  const inv = await novoInvestidor(ctx);
  const { pedido } = await pedidoComCobranca(ctx, inv);
  await pagarCobranca(ctx, pedido.txid!, entregaDireta(ctx));
  await ctx.drenar();
  return { ctx, inv };
}

describe('resgate com custódia verificada', () => {
  it('cotista assina → registro público → custódia valida tudo → paga uma vez', async () => {
    const { ctx, inv } = await investidorComCotas();
    const pos = await posicao(ctx, inv.usuario);
    expect(pos.cotasMicro).toBe(18_411_000);

    const r = await iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 5_000_000, sessao: null });
    expect(r.texto).toMatch(/Só eu posso dar esta ordem/);
    await autorizarResgate(ctx, { usuario: inv.usuario, resgateId: r.id, desafioId: r.desafio.id, assinatura: await inv.assinar(r.desafio.desafio) });
    await ctx.drenar();

    const final = (await ctx.db.query<{ estado: string }>('SELECT estado FROM resgates WHERE id = $1', [r.id]))[0];
    expect(final.estado).toBe('PAGO');
    const auditoria = await ctx.db.query<{ verificacao: string; aprovado: boolean }>('SELECT verificacao, aprovado FROM custodia_auditoria WHERE resgate_id = $1', [r.id]);
    expect(auditoria.every((a) => a.aprovado)).toBe(true);
    expect(auditoria.map((a) => a.verificacao)).toContain('assinado_pelo_cotista_certo');

    // Rodar o verificador de novo não paga de novo.
    await verificarECustodiar(ctx, r.id);
    const pagamentos = await ctx.db.query('SELECT * FROM custodia_pagamentos WHERE resgate_id = $1', [r.id]);
    expect(pagamentos).toHaveLength(1);
    expect((await posicao(ctx, inv.usuario)).cotasMicro).toBe(13_411_000);
  });

  it('registro público feito por outra conta → custódia recusa e não paga', async () => {
    const { ctx, inv } = await investidorComCotas();
    const r = await iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 1_000_000, sessao: null });
    // Alguém registra um resgate com o mesmo identificador a partir de outra conta.
    await ctx.rede.registrarResgateSimulado!({ resgateId: idDeRede(r.id) as Hex, cotista: '0x000000000000000000000000000000000000bEEF', quantidade: 1_000_000n });
    await ctx.db.query("UPDATE resgates SET estado = 'AUTORIZADO' WHERE id = $1", [r.id]);
    expect(await verificarECustodiar(ctx, r.id)).toBe('RECUSADO');
    expect(await ctx.db.query('SELECT * FROM custodia_pagamentos WHERE resgate_id = $1', [r.id])).toHaveLength(0);
  });

  it('consultas simultâneas não duplicam a conferência: 6 verificações na trilha, um pagamento', async () => {
    const { ctx, inv } = await investidorComCotas();
    const r = await iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 2_000_000, sessao: null });
    await ctx.rede.registrarResgateSimulado!({ resgateId: idDeRede(r.id) as Hex, cotista: inv.usuario.endereco as Hex, quantidade: 2_000_000n });
    await ctx.db.query("UPDATE resgates SET estado = 'AUTORIZADO' WHERE id = $1", [r.id]);
    // A tela consulta a cada segundo: três conferências disparadas ao mesmo tempo.
    await Promise.all([verificarECustodiar(ctx, r.id), verificarECustodiar(ctx, r.id), verificarECustodiar(ctx, r.id)]);
    const trilha = await ctx.db.query('SELECT * FROM custodia_auditoria WHERE resgate_id = $1', [r.id]);
    expect(trilha).toHaveLength(6);
    expect(await ctx.db.query('SELECT * FROM custodia_pagamentos WHERE resgate_id = $1', [r.id])).toHaveLength(1);
  });

  it('não resgata mais do que tem', async () => {
    const { ctx, inv } = await investidorComCotas();
    await expect(iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 999_000_000, sessao: null })).rejects.toThrow(/não tem/);
  });

  it('assinatura de outra pessoa não autoriza o resgate', async () => {
    const { ctx, inv } = await investidorComCotas();
    const intruso = await novoInvestidor(ctx);
    const r = await iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 1_000_000, sessao: null });
    await expect(
      autorizarResgate(ctx, { usuario: inv.usuario, resgateId: r.id, desafioId: r.desafio.id, assinatura: await intruso.assinar(r.desafio.desafio) }),
    ).rejects.toThrow(/confirmar que foi você/);
  });
});
