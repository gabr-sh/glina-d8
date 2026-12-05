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
  prepararRecuperacao,
  situacaoRecuperacao,
  verificarIdentidade,
  type Mudanca,
} from '@/lib/servicos/recuperacao';
import { TIPOS_RECUPERACAO, pedidoDosTermos } from '@/lib/rede/tipos-recuperacao';
import { buscarUsuario, buscarUsuarioPorQualquerCredencial, chaveDaCredencial } from '@/lib/servicos/usuarios';
import { iniciarResgate } from '@/lib/servicos/resgates';
import { RedeSimulada } from '@/lib/rede';
import { bytesDoDono } from '@/lib/rede/recuperacao';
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

type Conta = ReturnType<typeof privateKeyToAccount>;

/** Investidor com o kit de emergência criado (a chave do kit fica com ele, o servidor só vê o endereço). */
async function comRecuperacaoAtiva(ctx: CtxTeste) {
  const inv = await novoInvestidor(ctx);
  const kit = privateKeyToAccount(generatePrivateKey());
  await autorizar(ctx, inv, { tipo: 'ativar', chaveEmergencia: kit.address });
  return { ...inv, kit };
}

/** "Perdi meu celular": abre o kit, cria a chave nova, o kit assina os termos e a chave nova prova a posse. */
async function pedirRecuperacao(
  ctx: CtxTeste,
  inv: { kit: Conta },
  o: { ensaio?: boolean; kit?: Conta; assinaKit?: Conta; provaCom?: Conta } = {},
) {
  const nova = chaveNova();
  const kit = o.kit ?? inv.kit;
  const prep = await prepararRecuperacao(ctx, { chaveKit: kit.address, credencialId: nova.credencialId, chavePublica: nova.chavePublica, tipo: 'local' });
  const assinaturaKit = await (o.assinaKit ?? kit).signTypedData({
    domain: prep.dominio,
    types: TIPOS_RECUPERACAO,
    primaryType: 'Recuperacao',
    message: pedidoDosTermos(prep.termos),
  });
  const provaPosse: AssinaturaCliente = { tipo: 'local', credencialId: nova.credencialId, assinatura: await (o.provaCom ?? nova.conta).sign({ hash: prep.desafio.desafio }) };
  const pedido = {
    chaveKit: kit.address,
    credencialId: nova.credencialId,
    chavePublica: nova.chavePublica,
    tipo: 'local' as const,
    desafioId: prep.desafio.id,
    provaPosse,
    assinaturaKit,
    sessao: null,
    ensaio: o.ensaio,
  };
  const r = await iniciarRecuperacao(ctx, pedido);
  return { r, nova, pedido };
}

const vencerEspera = (ctx: CtxTeste, id: string) => ctx.db.query(`UPDATE recuperacoes SET executavel_em = now() - interval '1 second' WHERE id = $1`, [id]);
const eventos = async (ctx: CtxTeste, tipo: string) =>
  (await ctx.db.query<{ detalhe: Record<string, unknown> }>(`SELECT detalhe FROM eventos WHERE tipo = $1 ORDER BY id`, [tipo])).map((e) => e.detalhe);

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

describe('Glina Recovery · emergência (kit + Verificação Glina, espera, troca atômica)', () => {
  it('ensaio do palco: espera de teste de 10 s, marcada como teste; fora do ensaio, a espera configurada', async () => {
    const ctx = await novoCtx();
    for (const ensaio of [true, false]) {
      const inv = await comRecuperacaoAtiva(ctx);
      const { r } = await pedirRecuperacao(ctx, inv, { ensaio });
      const s = await verificarIdentidade(ctx, r.id);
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

  it('recuperação completa: o kit abre o pedido, a Glina confere, cotas bloqueadas só na espera, aparelho perdido perde a sessão', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r, nova } = await pedirRecuperacao(ctx, inv);
    // O pedido já nasce com a aprovação do kit; um guardião só não basta.
    expect(r).toMatchObject({ estado: 'AGUARDANDO_APROVACOES', aprovacoes: ['emergencia'], fluxo: 'kit' });
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(false);

    const s = await verificarIdentidade(ctx, r.id);
    expect(s).toMatchObject({ estado: 'EM_ESPERA', aprovacoes: ['emergencia', 'glina'], cotasBloqueadas: true });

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

  it('sem o kit não há pedido: assinatura de outra chave é recusada e nada é gravado', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const intruso = privateKeyToAccount(generatePrivateKey());
    await expect(pedirRecuperacao(ctx, inv, { assinaKit: intruso })).rejects.toThrow(/kit de emergência não confirmou/);
    expect((await ctx.db.query(`SELECT COUNT(*)::int n FROM recuperacoes`))[0].n).toBe(0);
  });

  it('a chave nova precisa provar que funciona: prova assinada por outra chave é recusada', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const outra = privateKeyToAccount(generatePrivateKey());
    await expect(pedirRecuperacao(ctx, inv, { provaCom: outra })).rejects.toThrow(/chave nova deste aparelho/);
    expect((await ctx.db.query(`SELECT COUNT(*)::int n FROM recuperacoes`))[0].n).toBe(0);
  });

  it('o desafio vale uma vez: repetir o mesmo pedido é recusado', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r, pedido } = await pedirRecuperacao(ctx, inv);
    await expect(iniciarRecuperacao(ctx, pedido)).rejects.toThrow(/expirou ou ficou velho/);
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('AGUARDANDO_APROVACOES');
  });

  it('kit desconhecido e kit substituído recebem a mesma resposta; o kit novo funciona', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const qualquer = privateKeyToAccount(generatePrivateKey());
    await expect(pedirRecuperacao(ctx, inv, { kit: qualquer })).rejects.toThrow(/Este kit não abre nenhuma conta/);

    // Gerar o kit novo: o antigo deixa de valer.
    const kitNovo = privateKeyToAccount(generatePrivateKey());
    await autorizar(ctx, inv, { tipo: 'ativar', chaveEmergencia: kitNovo.address });
    await expect(pedirRecuperacao(ctx, inv)).rejects.toThrow(/Este kit não abre nenhuma conta/);
    const { r } = await pedirRecuperacao(ctx, inv, { kit: kitNovo });
    expect(r.aprovacoes).toEqual(['emergencia']);
  });

  it('a pessoa de confiança simulada só aprova dentro do ensaio do palco', async () => {
    const ctx = await novoCtx();
    const fora = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, fora);
    await expect(aprovarPelaPessoaDeConfianca(ctx, r.id)).rejects.toThrow(/só aprova dentro do ensaio/);
    expect((await situacaoRecuperacao(ctx, r.id)).aprovacoes).toEqual(['emergencia']);

    const ensaio = await comRecuperacaoAtiva(ctx);
    const e = await pedirRecuperacao(ctx, ensaio, { ensaio: true });
    expect(e.r.pessoaDeConfiancaSimulada).toBe(true);
    expect((await aprovarPelaPessoaDeConfianca(ctx, e.r.id)).estado).toBe('EM_ESPERA');
  });

  it('aviso ao titular: quando o pedido é aberto e quando a espera começa', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv);
    expect((await eventos(ctx, 'aviso_enviado_ao_titular')).map((d) => d.momento)).toEqual(['pedido']);
    await verificarIdentidade(ctx, r.id);
    expect((await eventos(ctx, 'aviso_enviado_ao_titular')).map((d) => d.momento)).toEqual(['pedido', 'espera']);
  });

  it('pedido aberto antes da recuperação segura (caminho antigo) termina como antes', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const nova = chaveNova();
    const antigo = (await ctx.db.query<{ dono: string; indice: number }>(`SELECT dono, indice FROM donos_conta WHERE endereco_conta = $1 AND indice = 0`, [inv.usuario.endereco]))[0];
    const nonce = (await ctx.db.query<{ nonce: number }>(`SELECT nonce FROM recuperacao_config WHERE endereco_conta = $1`, [inv.usuario.endereco]))[0].nonce;
    // Uma linha como as gravadas antes do patch: sem aprovação do kit e com o fluxo padrão ('v1').
    await ctx.db.query(
      `INSERT INTO recuperacoes (id, endereco_conta, usuario_id, estado, novo_dono, nova_credencial_id, nova_chave_publica, novo_tipo, indice_antigo, dono_antigo, nonce)
       VALUES ('rec_antigo', $1, $2, 'AGUARDANDO_APROVACOES', $3, $4, $5, 'local', $6, $7, $8)`,
      [inv.usuario.endereco, inv.usuario.id, bytesDoDono('local', nova.chavePublica), nova.credencialId, nova.chavePublica, antigo.indice, antigo.dono, nonce],
    );
    await verificarIdentidade(ctx, 'rec_antigo');
    expect((await aprovarPelaPessoaDeConfianca(ctx, 'rec_antigo')).estado).toBe('EM_ESPERA');
    await vencerEspera(ctx, 'rec_antigo');
    await avancarRecuperacao(ctx, 'rec_antigo');
    expect((await situacaoRecuperacao(ctx, 'rec_antigo')).estado).toBe('CONCLUIDA');
  });

  it('o dono que ainda tem acesso cancela durante a espera: cotas liberadas e assinaturas antigas não valem mais', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv);
    await verificarIdentidade(ctx, r.id);
    expect((await estadoProtecao(ctx, inv.usuario)).pedidoEmAndamento?.estado).toBe('EM_ESPERA');

    await autorizar(ctx, inv, { tipo: 'cancelar' });
    expect((await situacaoRecuperacao(ctx, r.id)).estado).toBe('CANCELADA');
    expect(await contaEmRecuperacao(ctx.db, inv.usuario.endereco)).toBe(false);
    await vencerEspera(ctx, r.id);
    await avancarRecuperacao(ctx, r.id);
    expect((await buscarUsuario(ctx.db, inv.usuario.id))!.credencial_id).toBe(inv.usuario.credencial_id);

    // Um pedido novo nasce com o nonce novo.
    const outro = await pedirRecuperacao(ctx, inv);
    const nonces = await ctx.db.query<{ id: string; nonce: number }>('SELECT id, nonce FROM recuperacoes ORDER BY criado_em');
    expect(nonces.find((n) => n.id === outro.r.id)!.nonce).toBeGreaterThan(nonces.find((n) => n.id === r.id)!.nonce);
  });

  it('aprovações por pedido: dois pedidos abertos, o primeiro a ser confirmado vale e o outro cai', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const primeiro = await pedirRecuperacao(ctx, inv);
    const segundo = await pedirRecuperacao(ctx, inv);
    const nonceAntes = (await ctx.db.query<{ nonce: number }>(`SELECT nonce FROM recuperacao_config`))[0].nonce;
    expect((await verificarIdentidade(ctx, segundo.r.id)).estado).toBe('EM_ESPERA');
    expect((await situacaoRecuperacao(ctx, primeiro.r.id)).estado).toBe('CANCELADA');
    // Como no contrato: chegar ao quórum sobe o nonce (as assinaturas dos outros pedidos deixam de valer).
    expect((await ctx.db.query<{ nonce: number }>(`SELECT nonce FROM recuperacao_config`))[0].nonce).toBe(nonceAntes + 1);
    expect((await verificarIdentidade(ctx, primeiro.r.id)).estado).toBe('CANCELADA');
    const motivo = (await eventos(ctx, 'recuperacao_cancelada')).find((d) => d.recuperacao === primeiro.r.id);
    expect(motivo).toMatchObject({ por: 'outro_pedido', vencedor: segundo.r.id });
  });

  it('com um pedido na espera, outro não pode ser aberto', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r } = await pedirRecuperacao(ctx, inv);
    await verificarIdentidade(ctx, r.id);
    await expect(pedirRecuperacao(ctx, inv)).rejects.toThrow(/já está na espera/);
  });

  it('o dono cancela antes da confirmação: todos os pedidos abertos caem', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const a = await pedirRecuperacao(ctx, inv);
    const b = await pedirRecuperacao(ctx, inv);
    await autorizar(ctx, inv, { tipo: 'cancelar' });
    expect((await situacaoRecuperacao(ctx, a.r.id)).estado).toBe('CANCELADA');
    expect((await situacaoRecuperacao(ctx, b.r.id)).estado).toBe('CANCELADA');
    expect((await estadoProtecao(ctx, inv.usuario)).pedidoEmAndamento).toBeNull();
  });

  it('mudar os guardiões com um pedido aberto é recusado', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    await pedirRecuperacao(ctx, inv);
    await expect(prepararMudanca(ctx, inv.usuario, { tipo: 'ativar', chaveEmergencia: privateKeyToAccount(generatePrivateKey()).address })).rejects.toThrow(
      /pedido de recuperação em andamento/,
    );
  });

  it('cancelar durante a execução é recusado e não deixa a tela dizer "cancelado" com a chave trocada', async () => {
    const ctx = await novoCtx();
    const inv = await comRecuperacaoAtiva(ctx);
    const { r, nova } = await pedirRecuperacao(ctx, inv);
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
    const { r } = await pedirRecuperacao(ctx, inv);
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
    const { r } = await pedirRecuperacao(ctx, inv);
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
