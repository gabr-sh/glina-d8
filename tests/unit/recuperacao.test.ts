// Glina Recovery no servidor (rede simulada, mesmas regras do GlinaRecoveryController).

import { describe, it, expect } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import { novoCtx, novoInvestidor, type CtxTeste } from './ajuda';
import {
  aprovarPelaPessoaDeConfianca,
  avancarRecuperacao,
  confirmarMudanca,
  contaEmRecuperacao,
  estadoProtecao,
  iniciarRecuperacao,
  prepararMudanca,
  situacaoRecuperacao,
  verificarIdentidade,
  type Mudanca,
} from '@/lib/servicos/recuperacao';
import { buscarUsuario, buscarUsuarioPorQualquerCredencial, chaveDaCredencial, type Usuario } from '@/lib/servicos/usuarios';
import { iniciarResgate } from '@/lib/servicos/resgates';
import { RedeSimulada } from '@/lib/rede';
import type { AssinaturaCliente } from '@/lib/autenticacao';

type Inv = Awaited<ReturnType<typeof novoInvestidor>>;

async function autorizar(ctx: CtxTeste, inv: Inv, m: Mudanca, assinante = inv.assinar) {
  const p = await prepararMudanca(ctx, inv.usuario, m);
  return confirmarMudanca(ctx, inv.usuario, m, { desafioId: p.desafio.id, assinatura: await assinante(p.desafio.desafio) });
}

const chaveNova = () => {
  const c = privateKeyToAccount(generatePrivateKey());
  return { conta: c, credencialId: 'local-' + c.address, chavePublica: c.address };
};

async function comRecuperacaoAtiva(ctx: CtxTeste) {
  const inv = await novoInvestidor(ctx);
  const emergencia = privateKeyToAccount(generatePrivateKey());
  await autorizar(ctx, inv, { tipo: 'ativar', chaveEmergencia: emergencia.address });
  return inv;
}

async function pedirRecuperacao(ctx: CtxTeste, u: Usuario) {
  const nova = chaveNova();
  const r = await iniciarRecuperacao(ctx, { identificador: u.endereco, credencialId: nova.credencialId, chavePublica: nova.chavePublica, tipo: 'local', sessao: null });
  return { r, nova };
}

const vencerEspera = (ctx: CtxTeste, id: string) => ctx.db.query(`UPDATE recuperacoes SET executavel_em = now() - interval '1 second' WHERE id = $1`, [id]);

describe('Glina Recovery · segundo aparelho', () => {
  it('a conta autoriza uma segunda chave; ela entra e assina pela mesma conta', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const segunda = chaveNova();
    await autorizar(ctx, inv, { tipo: 'dispositivo', credencialId: segunda.credencialId, chavePublica: segunda.chavePublica, tipoChave: 'local', rotulo: 'Notebook' });

    const e = await estadoProtecao(ctx, inv.usuario);
    expect(e.dispositivos.map((d) => [d.indice, d.rotulo])).toEqual([
      [0, 'Aparelho principal'],
      [1, 'Notebook'],
    ]);
    expect((await buscarUsuarioPorQualquerCredencial(ctx.db, segunda.credencialId))?.id).toBe(inv.usuario.id);
    expect(await chaveDaCredencial(ctx.db, inv.usuario, segunda.credencialId)).toBe(segunda.chavePublica);
  });

  it('sem a assinatura de uma chave da conta, nada muda (outra chave qualquer é recusada)', async () => {
    const ctx = await novoCtx();
    const inv = await novoInvestidor(ctx);
    const intrusa = privateKeyToAccount(generatePrivateKey());
    const assinaIntrusa = async (d: string): Promise<AssinaturaCliente> => ({ tipo: 'local', assinatura: await intrusa.sign({ hash: d as Hex }) });
    const segunda = chaveNova();
    await expect(
      autorizar(ctx, inv, { tipo: 'dispositivo', credencialId: segunda.credencialId, chavePublica: segunda.chavePublica, tipoChave: 'local', rotulo: 'X' }, assinaIntrusa),
    ).rejects.toThrow(/confirmar que foi você/);
    expect((await estadoProtecao(ctx, inv.usuario)).dispositivos).toHaveLength(1);
  });
});

describe('Glina Recovery · emergência (2 de 3, espera, troca atômica)', () => {
  it('ensaio do palco: espera de teste de 10 s, marcada como teste; fora do ensaio, a espera configurada', async () => {
    const ctx = await novoCtx();
    for (const ensaio of [true, false]) {
      const inv = await comRecuperacaoAtiva(ctx);
      const nova = chaveNova();
      const r = await iniciarRecuperacao(ctx, { identificador: inv.usuario.endereco, credencialId: nova.credencialId, chavePublica: nova.chavePublica, tipo: 'local', sessao: null, ensaio });
      await verificarIdentidade(ctx, r.id);
      const s = await aprovarPelaPessoaDeConfianca(ctx, r.id);
      expect(s.estado).toBe('EM_ESPERA');
      expect(s.esperaDeTeste).toBe(ensaio);
      if (ensaio) {
        expect(s.esperaSegundos).toBe(10);
        expect(s.segundosRestantes).toBeLessThanOrEqual(20);
      } else {
        expect(s.segundosRestantes).toBeGreaterThan(20);
      }
    }
  });

  it('recuperação completa: mesma conta, chave nova, cotas bloqueadas só durante a espera, aparelho perdido perde a sessão', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r, nova } = await pedirRecuperacao(ctx, inv.usuario);
    expect(r.estado).toBe('AGUARDANDO_APROVACOES');

    // A Glina não assina sem conferir a identidade; um guardião só não basta.
    await aprovarPelaPessoaDeConfianca(ctx, r.id);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('AGUARDANDO_APROVACOES');
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(false);

    const s = await verificarIdentidade(ctx, r.id);
    expect(s).toMatchObject({ estado: 'EM_ESPERA', aprovacoes: ['confianca', 'glina'], cotasBloqueadas: true });

    // RecoveryLock: nem o servidor nem a "rede" aceitam resgate durante a espera.
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(true);
    await expect(iniciarResgate(ctx, { usuario: inv.usuario, cotasMicro: 1, sessao: null })).rejects.toThrow(/recuperação de acesso em andamento/);
    await expect(
      new RedeSimulada(ctx.db, 0).registrarResgateSimulado({ resgateId: ('0x' + '01'.repeat(32)) as Hex, cotista: inv.usuario.endereco, quantidade: 1n }),
    ).rejects.toThrow(/ContaEmRecuperacao/);

    // Antes do fim da espera, nada acontece.
    await avancarRecuperacao(ctx, r.id);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('EM_ESPERA');

    await vencerEspera(ctx, r.id);
    await Promise.all([avancarRecuperacao(ctx, r.id), avancarRecuperacao(ctx, r.id)]); // uma execução só
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CONCLUIDA');

    const depois = (await buscarUsuario(ctx.db, inv.usuario.id))!;
    expect(depois.endereco).toBe(inv.usuario.endereco); // mesma conta, mesmas cotas
    expect(depois.credencial_id).toBe(nova.credencialId);
    expect(depois.sessoes_validas_desde).not.toBeNull();
    const e = await estadoProtecao(ctx, depois);
    expect(e.dispositivos.map((d) => d.credencialId)).toEqual([nova.credencialId]); // a perdida saiu
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(false);
    const trocas = await ctx.db.query(`SELECT COUNT(*)::int n FROM eventos WHERE tipo = 'recuperacao_concluida'`);
    expect(trocas[0].n).toBe(1);
  });

  it('o dono que ainda tem acesso cancela durante a espera: cotas liberadas e assinaturas antigas não valem mais', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv.usuario);
    await aprovarPelaPessoaDeConfianca(ctx, r.id);
    await verificarIdentidade(ctx, r.id);
    expect((await estadoProtecao(ctx, inv.usuario)).pedidoEmAndamento?.estado).toBe('EM_ESPERA');

    await autorizar(ctx, inv, { tipo: 'cancelar' });
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CANCELADA');
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(false);
    await vencerEspera(ctx, r.id);
    await avancarRecuperacao(ctx, r.id);
    expect((await buscarUsuario(ctx.db, inv.usuario.id))!.credencial_id).toBe(inv.usuario.credencial_id);

    // Um pedido novo nasce com o nonce novo.
    const outro = await pedirRecuperacao(ctx, inv.usuario);
    const nonces = await ctx.db.query<{ id: string; nonce: number }>('SELECT id, nonce FROM recuperacoes ORDER BY criado_em');
    expect(nonces.find((n) => n.id === outro.r.id)!.nonce).toBeGreaterThan(nonces.find((n) => n.id === r.id)!.nonce);
  });

  it('um pedido por vez; conta sem recuperação ativa ou inexistente recebe a mesma resposta', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    await pedirRecuperacao(ctx, inv.usuario);
    await expect(pedirRecuperacao(ctx, inv.usuario)).rejects.toThrow(/em andamento/);

    const semProtecao = await novoInvestidor(ctx);
    const a = pedirRecuperacao(ctx, semProtecao.usuario);
    const b = iniciarRecuperacao(ctx, { identificador: '0x' + '9'.repeat(40), credencialId: 'x', chavePublica: chaveNova().chavePublica, tipo: 'local', sessao: null });
    await expect(a).rejects.toThrow(/Não encontramos uma conta com recuperação/);
    await expect(b).rejects.toThrow(/Não encontramos uma conta com recuperação/);
  });

  it('mudar os guardiões com um pedido aberto é recusado', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    await pedirRecuperacao(ctx, inv.usuario);
    await expect(prepararMudanca(ctx, inv.usuario, { tipo: 'ativar', chaveEmergencia: privateKeyToAccount(generatePrivateKey()).address })).rejects.toThrow(
      /pedido de recuperação em andamento/,
    );
  });

  it('cancelar durante a execução é recusado e não deixa a tela dizer "cancelado" com a chave trocada', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r, nova } = await pedirRecuperacao(ctx, inv.usuario);
    await aprovarPelaPessoaDeConfianca(ctx, r.id);
    await verificarIdentidade(ctx, r.id);
    // Simula o instante em que a troca está saindo (na rede, a execução leva alguns segundos).
    await ctx.db.query(`UPDATE recuperacoes SET estado = 'EXECUTANDO' WHERE id = $1`, [r.id]);
    await expect(autorizar(ctx, inv, { tipo: 'cancelar' })).rejects.toThrow(/já está sendo concluída/);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('EXECUTANDO');

    // Volta para a espera vencida e conclui normalmente: o evento final sai de EXECUTANDO.
    await ctx.db.query(`UPDATE recuperacoes SET estado = 'EM_ESPERA', executavel_em = now() - interval '1 second' WHERE id = $1`, [r.id]);
    await avancarRecuperacao(ctx, r.id);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CONCLUIDA');
    expect((await buscarUsuario(ctx.db, inv.usuario.id))!.credencial_id).toBe(nova.credencialId);
    const fim = await ctx.db.query<{ de_estado: string; para_estado: string }>(`SELECT de_estado, para_estado FROM eventos WHERE tipo = 'recuperacao_concluida'`);
    expect(fim).toEqual([{ de_estado: 'EXECUTANDO', para_estado: 'CONCLUIDA' }]);
  });

  it('pedido cancelado com a espera vencida nunca é executado', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv.usuario);
    await aprovarPelaPessoaDeConfianca(ctx, r.id);
    await verificarIdentidade(ctx, r.id);
    await vencerEspera(ctx, r.id);
    await ctx.db.query(`UPDATE recuperacoes SET estado = 'CANCELADA' WHERE id = $1`, [r.id]);
    await avancarRecuperacao(ctx, r.id);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CANCELADA');
    expect((await buscarUsuario(ctx.db, inv.usuario.id))!.credencial_id).toBe(inv.usuario.credencial_id);
  });

  it('próxima tentativa marcada no futuro: a consulta de status não executa antes da hora', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv.usuario);
    await aprovarPelaPessoaDeConfianca(ctx, r.id);
    await verificarIdentidade(ctx, r.id);
    await vencerEspera(ctx, r.id);
    await ctx.db.query(`UPDATE recuperacoes SET tentativas = 4, proxima_tentativa_em = now() + interval '10 minutes' WHERE id = $1`, [r.id]);
    await avancarRecuperacao(ctx, r.id);
    expect(await situacaoRecuperacao(ctx, r.id)).toMatchObject({ estado: 'EM_ESPERA', travada: true });
    await ctx.db.query(`UPDATE recuperacoes SET proxima_tentativa_em = now() - interval '1 second' WHERE id = $1`, [r.id]);
    await avancarRecuperacao(ctx, r.id);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CONCLUIDA');
  });
});
