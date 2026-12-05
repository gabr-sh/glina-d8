// Glina Recovery · serviço.
//
// Três camadas, da mais comum para a mais rara:
//   1. Passkey sincronizada (iCloud / Google): celular novo, mesma conta Apple/Google → só entrar.
//   2. Segundo aparelho: outra chave cadastrada como dona da MESMA conta (addOwnerPublicKey).
//   3. Emergência (perdeu tudo): 2 de 3 guardiões aprovam a troca da chave, com espera obrigatória
//      (72 h no produto; 2 min na demonstração), cotas bloqueadas durante a espera e cancelamento
//      possível por qualquer chave que ainda funcione. Depois, a chave nova entra e a perdida sai,
//      na mesma transação. Endereço e cotas continuam os mesmos.
//
// Guardiões (quórum 2 de 3):
//   A · Chave de emergência: gerada no aparelho da pessoa e guardada por ela (o servidor só vê o endereço).
//   B · Pessoa de confiança: na demonstração, uma chave do servidor faz esse papel (botão "simular").
//   C · Verificação Glina: só assina depois de conferir a identidade de novo.
// A Glina sozinha nunca chega ao quórum, e nenhum guardião consegue mover cotas: o controlador só
// sabe trocar uma chave por outra.
//
// Toda mudança na conta (aparelho novo, ativar a recuperação, cancelar) é autorizada por uma chave
// da própria conta: na rede real, é uma operação assinada pela passkey; na simulada, a assinatura do
// texto em português que a pessoa leu.

import { createHash } from 'node:crypto';
import { encodeFunctionData, getAddress, isAddress, type Address, type Hex } from 'viem';
import type { Consulta } from '../db';
import type { Ctx } from './contexto';
import { ErroNegocio } from './contexto';
import { chaveDaCredencial, type Usuario } from './usuarios';
import { consumirDesafio, criarDesafio, novoId, verificarAssinatura, type AssinaturaCliente } from '../autenticacao';
import { registrarEvento } from '../estados';
import { config } from '../config';
import { RECOVERY_CONTROLLER_ABI } from '../rede/abi-recuperacao';
import {
  CONTA_MULTIDONO_ABI,
  assinarComoGuardiao,
  bytesDoDono,
  enderecoControlador,
  enderecoGuardiaoConfiancaDemo,
  enderecoGuardiaoGlina,
  executarNaRede,
  indiceDoDono,
  lerGuardioes,
  lerNonce,
  lerPedido,
  quemAprovou,
  recuperacaoDisponivel,
  recuperacaoNaRedeReal,
  retransmitirAprovacao,
  type PedidoRecuperacao,
} from '../rede/recuperacao';

/** Espera de teste do ensaio com dois celulares no palco (o produto usa 72 h). */
export const ESPERA_DO_ENSAIO_SEGUNDOS = 10;

export const ESTADOS_RECUPERACAO = ['AGUARDANDO_APROVACOES', 'EM_ESPERA', 'EXECUTANDO', 'CONCLUIDA', 'CANCELADA'] as const;
export type EstadoRecuperacao = (typeof ESTADOS_RECUPERACAO)[number];
export type Papel = 'emergencia' | 'confianca' | 'glina';
const QUORUM = 2;

type Dono = {
  id: string;
  usuario_id: string;
  endereco_conta: string;
  indice: number;
  tipo: 'passkey' | 'local' | 'controlador';
  dono: string;
  credencial_id: string | null;
  chave_publica: string | null;
  rotulo: string;
  ativo: boolean;
  tx_hash: string | null;
  criado_em: Date;
};

type Config = { endereco_conta: string; usuario_id: string; guardioes: { papel: Papel; endereco: Address }[]; quorum: number; espera_segundos: number; nonce: number; tx_hash: string | null };

const MSG_JA_EXECUTANDO = 'A recuperação já está sendo concluída. Não dá mais para cancelar.';
/** Segundos até a próxima tentativa, por número de falhas seguidas; a última repete. */
const INTERVALOS_TENTATIVA = [10, 30, 120, 600, 1800];
const TENTATIVAS_ATE_TRAVAR = 4;

export type Recuperacao = {
  id: string;
  espera_teste_segundos: number | null;
  endereco_conta: string;
  usuario_id: string;
  sessao_demo: string | null;
  estado: EstadoRecuperacao;
  novo_dono: Hex;
  nova_credencial_id: string;
  nova_chave_publica: string;
  novo_tipo: 'passkey' | 'local';
  indice_antigo: number;
  dono_antigo: Hex;
  nonce: number;
  aprovacoes: { papel: Papel; guardiao: Address; assinatura: Hex; txHash?: string; em: string }[];
  executavel_em: Date | null;
  identidade_verificada_em: Date | null;
  tentativas?: number;
  proxima_tentativa_em?: Date | null;
  tx_hashes: string[];
  criado_em: Date;
};

export type Mudanca =
  | { tipo: 'dispositivo'; credencialId: string; chavePublica: string; tipoChave: 'passkey' | 'local'; rotulo: string }
  | { tipo: 'ativar'; chaveEmergencia: string }
  | { tipo: 'cancelar' };

export type Prova = { desafioId: string; assinatura: AssinaturaCliente } | { txHash: string };

const rede = () => (recuperacaoNaRedeReal() ? 'real' : 'simulada');

// ───────────────────────── Leitura ─────────────────────────

async function donos(q: Consulta, endereco: string) {
  return q.query<Dono>('SELECT * FROM donos_conta WHERE endereco_conta = $1 ORDER BY indice', [endereco]);
}

async function configDe(q: Consulta, endereco: string) {
  return (await q.query<Config>('SELECT * FROM recuperacao_config WHERE endereco_conta = $1', [endereco]))[0] ?? null;
}

async function emAndamento(q: Consulta, endereco: string) {
  return (
    await q.query<Recuperacao>(
      `SELECT * FROM recuperacoes WHERE endereco_conta = $1 AND estado IN ('AGUARDANDO_APROVACOES', 'EM_ESPERA', 'EXECUTANDO')`,
      [endereco],
    )
  )[0] ?? null;
}

/** RecoveryLock: com o quórum atingido, as cotas ficam paradas até a troca ou o cancelamento. */
export async function contaEmRecuperacao(q: Consulta, endereco: string) {
  const r = await q.query(`SELECT 1 FROM recuperacoes WHERE lower(endereco_conta) = lower($1) AND estado IN ('EM_ESPERA', 'EXECUTANDO')`, [endereco]);
  return r.length > 0;
}

/** A chave principal entra na lista de donos como índice 0 (a conta nasce com ela). */
async function garantirDonoInicial(q: Consulta, u: Usuario) {
  await q.query(
    `INSERT INTO donos_conta (id, usuario_id, endereco_conta, indice, tipo, dono, credencial_id, chave_publica, rotulo)
     SELECT $1, $2, $3, 0, $4, $5, $6, $7, 'Aparelho principal'
     WHERE NOT EXISTS (SELECT 1 FROM donos_conta WHERE endereco_conta = $3)
     ON CONFLICT (endereco_conta, indice) DO NOTHING`,
    [novoId('don_'), u.id, u.endereco, u.tipo_assinante, bytesDoDono(u.tipo_assinante, u.chave_publica), u.credencial_id, u.chave_publica],
  );
}

function guardioesPadrao(chaveEmergencia: Address): Config['guardioes'] {
  return [
    { papel: 'emergencia', endereco: chaveEmergencia },
    { papel: 'confianca', endereco: enderecoGuardiaoConfiancaDemo() },
    { papel: 'glina', endereco: enderecoGuardiaoGlina() },
  ];
}

/** O que a tela "Proteja suas cotas" mostra. */
export async function estadoProtecao(ctx: Ctx, u: Usuario) {
  await garantirDonoInicial(ctx.db, u);
  const [lista, cfg, pedido] = await Promise.all([donos(ctx.db, u.endereco), configDe(ctx.db, u.endereco), emAndamento(ctx.db, u.endereco)]);
  return {
    disponivel: recuperacaoDisponivel(),
    rede: rede(),
    conta: u.endereco,
    controlador: recuperacaoDisponivel() ? enderecoControlador() : null,
    esperaSegundos: config.recuperacaoEsperaSegundos,
    dispositivos: lista
      .filter((d) => d.ativo && d.tipo !== 'controlador')
      .map((d) => ({ indice: d.indice, rotulo: d.rotulo, tipo: d.tipo, credencialId: d.credencial_id, principal: d.credencial_id === u.credencial_id, desde: d.criado_em })),
    recuperacao: cfg ? { ativa: true, quorum: cfg.quorum, guardioes: cfg.guardioes, desde: null as Date | null } : { ativa: false },
    // Alguém pediu para trocar a chave desta conta: a pessoa vê e pode cancelar, se não foi ela.
    pedidoEmAndamento: pedido ? resumo(pedido) : null,
  };
}

function resumo(r: Recuperacao) {
  const restante = r.executavel_em ? Math.max(0, Math.ceil((new Date(r.executavel_em).getTime() - Date.now()) / 1000)) : null;
  const papeis = r.aprovacoes.map((a) => a.papel);
  return {
    id: r.id,
    estado: r.estado,
    criadoEm: r.criado_em,
    aprovacoes: papeis,
    quorum: QUORUM,
    identidadeVerificada: !!r.identidade_verificada_em,
    executavelEm: r.executavel_em,
    esperaDeTeste: r.espera_teste_segundos != null,
    segundosRestantes: restante,
    cotasBloqueadas: r.estado === 'EM_ESPERA' || r.estado === 'EXECUTANDO',
    /** A troca falhou na rede várias vezes: a tela avisa que a Glina está concluindo. */
    travada: (r.tentativas ?? 0) >= TENTATIVAS_ATE_TRAVAR,
    txHashes: r.tx_hashes,
  };
}

// ───────────────────────── Mudanças autorizadas pela própria conta ─────────────────────────

function referenciaDa(m: Mudanca) {
  return 'conta:' + createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 32);
}

function textoDa(m: Mudanca, u: Usuario) {
  if (m.tipo === 'dispositivo') {
    return `Eu autorizo "${m.rotulo}" como mais uma chave da minha conta Glina (${u.endereco}). Com ela, posso entrar e dar ordens como com este aparelho.`;
  }
  if (m.tipo === 'ativar') {
    return (
      `Eu ativo a recuperação de emergência da minha conta Glina (${u.endereco}). Se eu perder todas as minhas chaves, ` +
      `2 de 3 guardiões (minha chave de emergência, minha pessoa de confiança e a Verificação Glina) poderão trocar a chave ` +
      `perdida por uma nova, depois de uma espera obrigatória em que minhas cotas ficam bloqueadas e eu posso cancelar. ` +
      `Nenhum guardião consegue mover as minhas cotas.`
    );
  }
  return `Eu cancelo o pedido de recuperação da minha conta Glina (${u.endereco}). Fui eu que não pedi, ou desisti.`;
}

function validar(m: Mudanca) {
  if (m.tipo === 'dispositivo') {
    if (!m.credencialId || !m.chavePublica || !/^0x[0-9a-fA-F]+$/.test(m.chavePublica)) throw new ErroNegocio('Dados da nova chave incompletos.', 400);
    if (m.tipoChave === 'passkey') bytesDoDono('passkey', m.chavePublica);
    else if (!isAddress(m.chavePublica)) throw new ErroNegocio('Dados da nova chave incompletos.', 400);
    m.rotulo = (m.rotulo || 'Outro aparelho').slice(0, 40);
  }
  if (m.tipo === 'ativar' && !isAddress(m.chaveEmergencia)) throw new ErroNegocio('Chave de emergência inválida.', 400);
}

/** Chamadas que a conta precisa fazer (rede real): o app assina com a passkey e envia. */
async function chamadasDa(ctx: Ctx, m: Mudanca, u: Usuario): Promise<{ to: Address; data: Hex }[]> {
  const conta = u.endereco as Address;
  if (m.tipo === 'dispositivo') {
    if (m.tipoChave === 'passkey') {
      const xy = bytesDoDono('passkey', m.chavePublica);
      const x = ('0x' + xy.slice(2, 66)) as Hex;
      const y = ('0x' + xy.slice(66)) as Hex;
      return [{ to: conta, data: encodeFunctionData({ abi: CONTA_MULTIDONO_ABI, functionName: 'addOwnerPublicKey', args: [x, y] }) }];
    }
    return [{ to: conta, data: encodeFunctionData({ abi: CONTA_MULTIDONO_ABI, functionName: 'addOwnerAddress', args: [getAddress(m.chavePublica)] }) }];
  }
  const controlador = enderecoControlador();
  if (m.tipo === 'ativar') {
    const g = guardioesPadrao(getAddress(m.chaveEmergencia));
    const instalado = (await donos(ctx.db, u.endereco)).some((d) => d.tipo === 'controlador' && d.ativo);
    return [
      ...(instalado ? [] : [{ to: conta, data: encodeFunctionData({ abi: CONTA_MULTIDONO_ABI, functionName: 'addOwnerAddress', args: [controlador] }) }]),
      { to: controlador, data: encodeFunctionData({ abi: RECOVERY_CONTROLLER_ABI, functionName: 'configurar', args: [g.map((x) => x.endereco), QUORUM] }) },
    ];
  }
  return [{ to: controlador, data: encodeFunctionData({ abi: RECOVERY_CONTROLLER_ABI, functionName: 'cancelar', args: [] }) }];
}

/** Passo 1: o texto em português e, na rede real, as chamadas que a conta vai assinar. */
export async function prepararMudanca(ctx: Ctx, u: Usuario, m: Mudanca) {
  if (!recuperacaoDisponivel()) throw new ErroNegocio('A recuperação ainda não está publicada nesta rede.', 409, 'indisponivel');
  validar(m);
  await garantirDonoInicial(ctx.db, u);
  await conferirAntes(ctx, u, m);
  const texto = textoDa(m, u);
  const desafio = await criarDesafio(ctx.db, 'conta', texto, u.id, referenciaDa(m));
  return { texto, desafio, operacao: recuperacaoNaRedeReal() ? { conta: u.endereco, chamadas: await chamadasDa(ctx, m, u) } : null };
}

async function conferirAntes(ctx: Ctx, u: Usuario, m: Mudanca) {
  if (m.tipo === 'dispositivo') {
    const usada = await ctx.db.query(
      `SELECT 1 FROM usuarios WHERE credencial_id = $1 UNION SELECT 1 FROM donos_conta WHERE credencial_id = $1 AND ativo`,
      [m.credencialId],
    );
    if (usada.length) throw new ErroNegocio('Esta chave já está cadastrada.', 409, 'chave_repetida');
  }
  if (m.tipo === 'ativar' && (await emAndamento(ctx.db, u.endereco))) {
    throw new ErroNegocio('Há um pedido de recuperação em andamento. Resolva-o antes de mudar os guardiões.', 409);
  }
  if (m.tipo === 'cancelar') {
    const aberto = await emAndamento(ctx.db, u.endereco);
    if (!aberto) throw new ErroNegocio('Não há pedido de recuperação para cancelar.', 409);
    if (aberto.estado === 'EXECUTANDO') throw new ErroNegocio(MSG_JA_EXECUTANDO, 409, 'executando');
  }
}

/** Passo 2: com a prova de que a conta autorizou, registra a mudança. */
export async function confirmarMudanca(ctx: Ctx, u: Usuario, m: Mudanca, prova: Prova, origem?: string) {
  validar(m);
  let txHash: string | null = null;
  if ('txHash' in prova) {
    if (!recuperacaoNaRedeReal()) throw new ErroNegocio('Nesta rede, a mudança é confirmada com a sua assinatura.', 400);
    txHash = prova.txHash;
    await conferirNaRede(u, m);
  } else {
    if (recuperacaoNaRedeReal()) throw new ErroNegocio('Na rede real, a mudança é feita pela própria conta.', 400);
    const d = await consumirDesafio(ctx.db, prova.desafioId, 'conta', referenciaDa(m));
    if (!d || d.usuario_id !== u.id) throw new ErroNegocio('A autorização expirou. Tente de novo.', 409);
    const chave = await chaveDaCredencial(ctx.db, u, prova.assinatura.credencialId);
    if (!(await verificarAssinatura(d.desafio as Hex, chave, prova.assinatura, origem))) {
      throw new ErroNegocio('Não conseguimos confirmar que foi você.', 401, 'assinatura_invalida');
    }
  }
  return ctx.db.tx(async (q) => {
    await q.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['conta:' + u.endereco]);
    if (m.tipo === 'dispositivo') return adicionarDono(q, u, m, txHash);
    if (m.tipo === 'ativar') return ativar(q, u, getAddress(m.chaveEmergencia), txHash);
    return cancelar(q, u, 'conta', txHash);
  });
}

/** Rede real: confere no contrato que a operação da conta fez mesmo o que diz. */
async function conferirNaRede(u: Usuario, m: Mudanca) {
  const conta = u.endereco as Address;
  if (m.tipo === 'dispositivo') {
    if ((await indiceDoDono(conta, bytesDoDono(m.tipoChave, m.chavePublica))) === null) throw new ErroNegocio('A rede ainda não mostra a nova chave. Tente de novo.', 409);
  } else if (m.tipo === 'ativar') {
    const { guardioes, quorum } = await lerGuardioes(conta);
    const esperado = guardioesPadrao(getAddress(m.chaveEmergencia)).map((g) => g.endereco);
    if (quorum !== QUORUM || guardioes.join() !== esperado.join()) throw new ErroNegocio('A rede ainda não mostra os guardiões. Tente de novo.', 409);
  } else if ((await lerPedido(conta)).aberto) {
    throw new ErroNegocio('A rede ainda mostra o pedido aberto. Tente de novo.', 409);
  }
}

async function proximoIndice(q: Consulta, endereco: string) {
  return Number((await q.query<{ n: number }>('SELECT COALESCE(MAX(indice), -1) + 1 AS n FROM donos_conta WHERE endereco_conta = $1', [endereco]))[0].n);
}

async function indiceNovo(q: Consulta, endereco: string, dono: Hex) {
  if (!recuperacaoNaRedeReal()) return proximoIndice(q, endereco);
  return (await indiceDoDono(endereco as Address, dono)) ?? proximoIndice(q, endereco);
}

async function adicionarDono(q: Consulta, u: Usuario, m: Extract<Mudanca, { tipo: 'dispositivo' }>, txHash: string | null) {
  const dono = bytesDoDono(m.tipoChave, m.chavePublica);
  const indice = await indiceNovo(q, u.endereco, dono);
  await q.query(
    `INSERT INTO donos_conta (id, usuario_id, endereco_conta, indice, tipo, dono, credencial_id, chave_publica, rotulo, tx_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [novoId('don_'), u.id, u.endereco, indice, m.tipoChave, dono, m.credencialId, m.chavePublica, m.rotulo, txHash],
  );
  await registrarEvento(q, { tipo: 'dono_adicionado', detalhe: { conta: u.endereco, indice, rotulo: m.rotulo, txHash } });
  return { ok: true, indice };
}

async function ativar(q: Consulta, u: Usuario, chaveEmergencia: Address, txHash: string | null) {
  const instalado = (await donos(q, u.endereco)).some((d) => d.tipo === 'controlador' && d.ativo);
  const controlador = enderecoControlador();
  if (!instalado) {
    const dono = bytesDoDono('endereco', controlador);
    const indice = await indiceNovo(q, u.endereco, dono);
    await q.query(
      `INSERT INTO donos_conta (id, usuario_id, endereco_conta, indice, tipo, dono, rotulo, tx_hash)
       VALUES ($1, $2, $3, $4, 'controlador', $5, 'Controlador de recuperação', $6)`,
      [novoId('don_'), u.id, u.endereco, indice, dono, txHash],
    );
  }
  const guardioes = guardioesPadrao(chaveEmergencia);
  // configurar() no contrato também incrementa o nonce: assinaturas antigas deixam de valer.
  await q.query(
    `INSERT INTO recuperacao_config (endereco_conta, usuario_id, guardioes, quorum, espera_segundos, tx_hash, nonce)
     VALUES ($1, $2, $3, $4, $5, $6, 1)
     ON CONFLICT (endereco_conta) DO UPDATE SET guardioes = EXCLUDED.guardioes, quorum = EXCLUDED.quorum,
       espera_segundos = EXCLUDED.espera_segundos, tx_hash = EXCLUDED.tx_hash, nonce = recuperacao_config.nonce + 1`,
    [u.endereco, u.id, JSON.stringify(guardioes), QUORUM, config.recuperacaoEsperaSegundos, txHash],
  );
  await registrarEvento(q, { tipo: 'recuperacao_ativada', detalhe: { conta: u.endereco, guardioes, quorum: QUORUM, txHash } });
  return { ok: true, guardioes, quorum: QUORUM };
}

async function cancelar(q: Consulta, u: Usuario, por: 'conta' | 'guardioes', txHash: string | null) {
  const r = await emAndamento(q, u.endereco);
  if (!r) return { ok: true, cancelada: null };
  // Durante a execução a troca já está saindo (na rede, ela é atômica e não volta atrás): cancelar ali
  // deixaria a tela dizendo "cancelado" com a chave trocada. Só antes de executar.
  if (r.estado === 'EXECUTANDO') throw new ErroNegocio(MSG_JA_EXECUTANDO, 409, 'executando');
  const feito = await q.query(
    `UPDATE recuperacoes SET estado = 'CANCELADA', atualizado_em = now(), tx_hashes = tx_hashes || $2::jsonb
     WHERE id = $1 AND estado IN ('AGUARDANDO_APROVACOES', 'EM_ESPERA') RETURNING id`,
    [r.id, JSON.stringify(txHash ? [txHash] : [])],
  );
  if (!feito.length) throw new ErroNegocio(MSG_JA_EXECUTANDO, 409, 'executando');
  await q.query('UPDATE recuperacao_config SET nonce = nonce + 1 WHERE endereco_conta = $1', [u.endereco]);
  await registrarEvento(q, { sessao: r.sessao_demo, tipo: 'recuperacao_cancelada', de: r.estado, para: 'CANCELADA', detalhe: { recuperacao: r.id, por, txHash } });
  return { ok: true, cancelada: r.id };
}

// ───────────────────────── "Perdi meu celular" ─────────────────────────

/** Abre o pedido: quem perdeu tudo cria uma chave nova NESTE aparelho e diz qual é a conta. */
export async function iniciarRecuperacao(
  ctx: Ctx,
  p: { identificador: string; credencialId: string; chavePublica: string; tipo: 'passkey' | 'local'; sessao: string | null; ensaio?: boolean },
) {
  if (!recuperacaoDisponivel()) throw new ErroNegocio('A recuperação ainda não está publicada nesta rede.', 409, 'indisponivel');
  const ident = p.identificador.trim().toLowerCase();
  const u = (
    await ctx.db.query<Usuario>('SELECT * FROM usuarios WHERE lower(endereco) = $1 OR lower(email) = $1 ORDER BY criado_em LIMIT 1', [ident])
  )[0];
  const cfg = u ? await configDe(ctx.db, u.endereco) : null;
  // Mesma resposta para "conta não existe" e "conta sem recuperação": não revela quem é cliente.
  if (!u || !cfg) throw new ErroNegocio('Não encontramos uma conta com recuperação de emergência ativada para esse dado.', 404, 'sem_recuperacao');
  validar({ tipo: 'dispositivo', credencialId: p.credencialId, chavePublica: p.chavePublica, tipoChave: p.tipo, rotulo: 'Aparelho recuperado' });

  const antigo = (await donos(ctx.db, u.endereco)).find((d) => d.ativo && d.credencial_id === u.credencial_id);
  if (!antigo) throw new ErroNegocio('Não encontramos a chave principal desta conta.', 409);
  const novoDono = bytesDoDono(p.tipo, p.chavePublica);
  const conta = getAddress(u.endereco);
  const nonce = recuperacaoNaRedeReal() ? Number(await lerNonce(conta)) : cfg.nonce;
  const indiceAntigo = recuperacaoNaRedeReal() ? ((await indiceDoDono(conta, antigo.dono as Hex)) ?? antigo.indice) : antigo.indice;

  const id = novoId('rec_') + novoId();
  // Ensaio do palco (dois celulares emulados): espera de TESTE de 10 s, só na rede simulada. Na rede
  // real, a espera é a do contrato e não muda por pedido.
  const esperaTeste = p.ensaio && !recuperacaoNaRedeReal() ? ESPERA_DO_ENSAIO_SEGUNDOS : null;
  try {
    await ctx.db.query(
      `INSERT INTO recuperacoes (id, endereco_conta, usuario_id, sessao_demo, estado, novo_dono, nova_credencial_id, nova_chave_publica, novo_tipo,
                                 indice_antigo, dono_antigo, nonce, espera_teste_segundos)
       VALUES ($1, $2, $3, $4, 'AGUARDANDO_APROVACOES', $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, u.endereco, u.id, p.sessao, novoDono, p.credencialId, p.chavePublica, p.tipo, indiceAntigo, antigo.dono, nonce, esperaTeste],
    );
  } catch {
    throw new ErroNegocio('Já existe um pedido de recuperação em andamento para esta conta.', 409, 'em_andamento');
  }
  await registrarEvento(ctx.db, { sessao: p.sessao, tipo: 'recuperacao_solicitada', para: 'AGUARDANDO_APROVACOES', detalhe: { recuperacao: id, conta: u.endereco } });
  return situacaoRecuperacao(ctx, id);
}

async function carregar(q: Consulta, id: string) {
  const r = (await q.query<Recuperacao>('SELECT * FROM recuperacoes WHERE id = $1', [id]))[0];
  if (!r) throw new ErroNegocio('Pedido de recuperação não encontrado.', 404);
  return r;
}

const pedidoDe = (r: Recuperacao): PedidoRecuperacao => ({
  conta: getAddress(r.endereco_conta),
  novoDono: r.novo_dono,
  indiceAntigo: BigInt(r.indice_antigo),
  donoAntigo: r.dono_antigo,
  nonce: BigInt(r.nonce),
});

/**
 * Verificação Glina. Na demonstração, a conferência de identidade é simulada (no produto: selfie
 * com prova de vida + documento, comparados com o cadastro). Só depois dela a Glina assina.
 */
export async function verificarIdentidade(ctx: Ctx, id: string) {
  const r = await carregar(ctx.db, id);
  if (r.estado !== 'AGUARDANDO_APROVACOES') return situacaoRecuperacao(ctx, id);
  await ctx.db.query('UPDATE recuperacoes SET identidade_verificada_em = COALESCE(identidade_verificada_em, now()) WHERE id = $1', [id]);
  await registrarEvento(ctx.db, { sessao: r.sessao_demo, tipo: 'identidade_verificada', detalhe: { recuperacao: id, simulada: true } });
  return aprovar(ctx, id, 'glina');
}

/** DEMONSTRAÇÃO: a pessoa de confiança aprovaria no aparelho dela; aqui, um botão faz esse papel. */
export const aprovarPelaPessoaDeConfianca = (ctx: Ctx, id: string) => aprovar(ctx, id, 'confianca');

async function aprovar(ctx: Ctx, id: string, papel: 'glina' | 'confianca') {
  const r = await carregar(ctx.db, id);
  if (r.estado !== 'AGUARDANDO_APROVACOES' || r.aprovacoes.some((a) => a.papel === papel)) return situacaoRecuperacao(ctx, id);
  if (papel === 'glina' && !r.identidade_verificada_em) throw new ErroNegocio('A Verificação Glina só assina depois de conferir a identidade.', 409);
  const cfg = await configDe(ctx.db, r.endereco_conta);
  const guardiao = cfg?.guardioes.find((g) => g.papel === papel)?.endereco;
  if (!cfg || !guardiao) throw new ErroNegocio('Guardião não configurado.', 409);

  const pedido = pedidoDe(r);
  const assinatura = await assinarComoGuardiao(papel, pedido);
  let txHash: string | undefined;
  let executavelEmRede: number | null = null;
  if (recuperacaoNaRedeReal()) {
    txHash = await retransmitirAprovacao(pedido, guardiao, assinatura);
    const p = await lerPedido(pedido.conta);
    executavelEmRede = p.executavelEm || null;
  } else {
    // Mesmas regras do contrato: o nonce vigente e a assinatura do guardião configurado.
    if (cfg.nonce !== r.nonce) throw new ErroNegocio('Este pedido ficou velho (a configuração mudou). Comece de novo.', 409);
    if ((await quemAprovou(pedido, assinatura)).toLowerCase() !== guardiao.toLowerCase()) throw new Error('AssinaturaInvalida');
  }

  const aprovacao = { papel, guardiao, assinatura, txHash, em: new Date().toISOString() };
  return ctx.db.tx(async (q) => {
    const atual = (await q.query<Recuperacao>('SELECT * FROM recuperacoes WHERE id = $1 FOR UPDATE', [id]))[0];
    if (atual.estado !== 'AGUARDANDO_APROVACOES' || atual.aprovacoes.some((a) => a.papel === papel)) return resumoPublico(atual);
    const aprovacoes = [...atual.aprovacoes, aprovacao];
    const quorum = aprovacoes.length >= cfg.quorum;
    const executavelEm = quorum ? (executavelEmRede ? new Date(executavelEmRede * 1000) : new Date(Date.now() + (atual.espera_teste_segundos ?? cfg.espera_segundos) * 1000)) : null;
    await q.query(
      `UPDATE recuperacoes SET aprovacoes = $2, estado = $3, executavel_em = $4, tx_hashes = tx_hashes || $5::jsonb, atualizado_em = now() WHERE id = $1`,
      [id, JSON.stringify(aprovacoes), quorum ? 'EM_ESPERA' : 'AGUARDANDO_APROVACOES', executavelEm, JSON.stringify(txHash ? [txHash] : [])],
    );
    await registrarEvento(q, { sessao: r.sessao_demo, tipo: 'guardiao_aprovou', detalhe: { recuperacao: id, papel, guardiao, txHash } });
    if (quorum) {
      await registrarEvento(q, {
        sessao: r.sessao_demo,
        tipo: 'recuperacao_em_espera',
        de: 'AGUARDANDO_APROVACOES',
        para: 'EM_ESPERA',
        detalhe: { recuperacao: id, executavelEm, cotasBloqueadas: true },
      });
    }
    return resumoPublico(await carregar(q, id));
  });
}

/**
 * Depois da espera, troca a chave (qualquer um pode pedir; aqui, a própria consulta de status).
 * Uma execução por vez: só quem passa EM_ESPERA → EXECUTANDO segue.
 */
export async function avancarRecuperacao(ctx: Ctx, id: string) {
  const tomada = await ctx.db.query<Recuperacao>(
    `UPDATE recuperacoes SET estado = 'EXECUTANDO', atualizado_em = now()
     WHERE id = $1 AND estado = 'EM_ESPERA' AND executavel_em <= now()
       AND (proxima_tentativa_em IS NULL OR proxima_tentativa_em <= now()) RETURNING *`,
    [id],
  );
  const r = tomada[0];
  if (!r) return;
  let txHash: string | null = null;
  try {
    if (recuperacaoNaRedeReal()) txHash = await executarNaRede(getAddress(r.endereco_conta));
  } catch (e) {
    // Volta para a espera, mas com intervalo crescente: sem isso, cada consulta de status (a cada poucos
    // segundos com a tela aberta) virava uma nova tentativa na rede, com gás a cada vez.
    const tentativas = (r.tentativas ?? 0) + 1;
    const intervalo = INTERVALOS_TENTATIVA[Math.min(tentativas, INTERVALOS_TENTATIVA.length) - 1];
    await ctx.db.query(
      `UPDATE recuperacoes SET estado = 'EM_ESPERA', tentativas = $2, proxima_tentativa_em = now() + ($3 || ' seconds')::interval, atualizado_em = now()
       WHERE id = $1 AND estado = 'EXECUTANDO'`,
      [id, tentativas, String(intervalo)],
    );
    await registrarEvento(ctx.db, {
      sessao: r.sessao_demo,
      tipo: tentativas === TENTATIVAS_ATE_TRAVAR ? 'recuperacao_travada' : 'recuperacao_tentativa_falhou',
      de: 'EXECUTANDO',
      para: 'EM_ESPERA',
      detalhe: { recuperacao: id, tentativas, proximaEmSegundos: intervalo, erro: e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200) },
    });
    console.error(`[recuperação] execução falhou (tentativa ${tentativas}); próxima em ${intervalo} s`, e);
    return;
  }
  await ctx.db.tx(async (q) => {
    await q.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['conta:' + r.endereco_conta]);
    // Só conclui quem ainda está executando: se o estado mudou no meio, nada é trocado.
    const ainda = await q.query(`UPDATE recuperacoes SET estado = 'CONCLUIDA', atualizado_em = now(), tx_hashes = tx_hashes || $2::jsonb WHERE id = $1 AND estado = 'EXECUTANDO' RETURNING id`, [
      id,
      JSON.stringify(txHash ? [txHash] : []),
    ]);
    if (!ainda.length) return;
    // Troca atômica (no contrato, na mesma transação): a chave nova entra, a perdida sai.
    await q.query(`UPDATE donos_conta SET ativo = false, removido_em = now() WHERE endereco_conta = $1 AND indice = $2`, [r.endereco_conta, r.indice_antigo]);
    const indice = await indiceNovo(q, r.endereco_conta, r.novo_dono);
    await q.query(
      `INSERT INTO donos_conta (id, usuario_id, endereco_conta, indice, tipo, dono, credencial_id, chave_publica, rotulo, tx_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Aparelho recuperado', $9)`,
      [novoId('don_'), r.usuario_id, r.endereco_conta, indice, r.novo_tipo, r.novo_dono, r.nova_credencial_id, r.nova_chave_publica, txHash],
    );
    // A conta (mesmo endereço, mesmas cotas) passa a entrar com a chave nova; sessões antigas caem.
    await q.query(
      `UPDATE usuarios SET credencial_id = $2, chave_publica = $3, tipo_assinante = $4, sessoes_validas_desde = now() WHERE id = $1`,
      [r.usuario_id, r.nova_credencial_id, r.nova_chave_publica, r.novo_tipo],
    );
    await q.query('UPDATE recuperacao_config SET nonce = nonce + 1 WHERE endereco_conta = $1', [r.endereco_conta]);
    await registrarEvento(q, {
      sessao: r.sessao_demo,
      tipo: 'recuperacao_concluida',
      de: 'EXECUTANDO',
      para: 'CONCLUIDA',
      detalhe: { recuperacao: id, conta: r.endereco_conta, indiceRemovido: r.indice_antigo, indiceNovo: indice, txHash },
    });
  });
}

function resumoPublico(r: Recuperacao) {
  const c = r.endereco_conta;
  return { ...resumo(r), conta: c.slice(0, 6) + '…' + c.slice(-4), rede: rede(), esperaSegundos: r.espera_teste_segundos ?? config.recuperacaoEsperaSegundos };
}

/** Status para quem está recuperando (o id do pedido, longo e aleatório, é a credencial dele). */
export async function situacaoRecuperacao(ctx: Ctx, id: string) {
  const r = await carregar(ctx.db, id);
  return resumoPublico(r);
}
