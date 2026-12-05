'use client';

// Glina Recovery no app: outro aparelho, recuperação de emergência e "perdi meu celular".
// Toda mudança na conta é autorizada por uma chave da própria conta (este aparelho).

import type { Address, Hex } from 'viem';
import { createWebAuthnCredential } from 'viem/account-abstraction';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { adotarAcesso, assinar, lerAcesso, postar, ErroApi, type AcessoLocal } from './acesso';
import { chaveDoAparelho } from './aparelho';
import { embalarKit, linkDoKit } from './kit';
import { TIPOS_RECUPERACAO, pedidoDosTermos, type DominioRecuperacao, type TermosRecuperacao } from '../rede/tipos-recuperacao';

export type Mudanca =
  | { tipo: 'dispositivo'; credencialId: string; chavePublica: string; tipoChave: 'passkey' | 'local'; rotulo: string }
  | { tipo: 'ativar'; chaveEmergencia: string }
  | { tipo: 'cancelar' };

export type EstadoProtecao = {
  disponivel: boolean;
  rede: 'real' | 'simulada';
  conta: Address;
  esperaSegundos: number;
  dispositivos: { indice: number; rotulo: string; tipo: string; credencialId: string | null; principal: boolean; desde: string }[];
  recuperacao: { ativa: true; quorum: number; guardioes: { papel: 'emergencia' | 'confianca' | 'glina'; endereco: Address }[] } | { ativa: false };
  pedidoEmAndamento: SituacaoRecuperacao | null;
};

export type SituacaoRecuperacao = {
  id: string;
  estado: 'AGUARDANDO_APROVACOES' | 'EM_ESPERA' | 'EXECUTANDO' | 'CONCLUIDA' | 'CANCELADA';
  aprovacoes: ('emergencia' | 'confianca' | 'glina')[];
  quorum: number;
  identidadeVerificada: boolean;
  executavelEm: string | null;
  segundosRestantes: number | null;
  cotasBloqueadas: boolean;
  txHashes: string[];
  conta?: string;
  rede?: 'real' | 'simulada';
  esperaSegundos?: number;
  /** Espera curta de teste (ensaio do palco com dois celulares). */
  esperaDeTeste?: boolean;
  /** Só no ensaio do palco existe o botão que simula a pessoa de confiança. */
  pessoaDeConfiancaSimulada?: boolean;
  /** 'kit' = aberto pelo kit de emergência; 'v1' = pedido de antes da recuperação segura. */
  fluxo?: 'kit' | 'v1';
  /** A troca falhou na rede várias vezes; a Glina conclui e avisa. */
  travada?: boolean;
};

/** Prepara, autoriza com a chave deste aparelho e confirma uma mudança na conta. */
export async function mudarConta(mudanca: Mudanca, acesso: AcessoLocal | null = lerAcesso()) {
  const p = await postar<{ desafio: { id: string; desafio: Hex }; operacao: { chamadas: { to: Address; data: Hex }[] } | null }>('/api/protecao/preparar', { mudanca });
  if (p.operacao) {
    if (!acesso) throw new ErroApi('Entre de novo neste aparelho para autorizar.', 401);
    const { enviarChamadasDaConta } = await import('./conta-na-rede');
    const txHash = await enviarChamadasDaConta(acesso, p.operacao.chamadas);
    return postar('/api/protecao/confirmar', { mudanca, txHash });
  }
  // Assina com a chave DESTE aparelho (que já é dona da conta), nunca com uma recém-criada.
  const assinatura = await assinar(p.desafio.desafio, acesso);
  return postar('/api/protecao/confirmar', { mudanca, desafioId: p.desafio.id, assinatura });
}

/**
 * Cadastra outra chave (outro celular, um computador ou uma chave de segurança). O próprio sistema
 * oferece "usar outro aparelho" e mostra um QR code para o celular que vai guardar a chave.
 */
export async function cadastrarOutroAparelho(rotulo: string) {
  const cred = await createWebAuthnCredential({ name: 'Investidor Glina · ' + rotulo, rp: { id: window.location.hostname, name: 'Glina' } });
  return mudarConta({ tipo: 'dispositivo', credencialId: cred.id, chavePublica: cred.publicKey, tipoChave: 'passkey', rotulo });
}

/**
 * Cria (ou troca) o kit de emergência. A chave nasce aqui e só a pessoa a guarda (o servidor recebe
 * apenas o endereço). Devolve o link do kit, que vira um QR para imprimir ou salvar em PDF. Um kit
 * criado antes deixa de valer. Com PIN, a chave vai cifrada dentro do link.
 */
export async function ativarRecuperacao(pin?: string) {
  const chavePrivada = generatePrivateKey();
  const endereco = privateKeyToAccount(chavePrivada).address;
  // Embala antes de mudar a conta: um PIN inválido não deixa a conta com um kit que ninguém guardou.
  const kit = await embalarKit(chavePrivada, pin || undefined);
  await mudarConta({ tipo: 'ativar', chaveEmergencia: endereco });
  return { endereco, link: linkDoKit(kit, window.location.origin), comPin: !!pin };
}

export const cancelarRecuperacao = () => mudarConta({ tipo: 'cancelar' });

// ───────────────────────── "Perdi meu celular" ─────────────────────────

const CHAVE_PENDENTE = chaveDoAparelho('glina-recuperacao-v1');
type Pendente = { id: string; acesso: AcessoLocal };

export function recuperacaoPendente(): Pendente | null {
  try {
    const v = localStorage.getItem(CHAVE_PENDENTE);
    return v ? (JSON.parse(v) as Pendente) : null;
  } catch {
    return null;
  }
}

export function esquecerRecuperacao() {
  try {
    localStorage.removeItem(CHAVE_PENDENTE);
  } catch {
    /* nada */
  }
}

/** A recuperação está disponível nesta publicação? Pergunta antes de criar qualquer chave. */
export async function recuperacaoDisponivelAqui() {
  try {
    const r = await fetch('/api/config', { cache: 'no-store' });
    const c = (await r.json()) as { recuperacao?: boolean };
    return c.recuperacao !== false;
  } catch {
    return true; // sem resposta: o servidor diz depois, com a mensagem dele
  }
}

/**
 * "Perdi meu celular" com o kit aberto: cria a chave nova neste aparelho, o kit assina os termos
 * exatos (conta, chave nova, chave antiga, nonce) e a chave nova assina o desafio do servidor (prova
 * de que funciona). A chave do kit só vive na memória desta página durante esse passo.
 */
export async function pedirRecuperacao(chaveDoKit: Hex, comBiometria: boolean, sessao?: string | null) {
  const kit = privateKeyToAccount(chaveDoKit);
  let acesso: AcessoLocal;
  if (comBiometria) {
    const cred = await createWebAuthnCredential({ name: 'Investidor Glina', rp: { id: window.location.hostname, name: 'Glina' } });
    acesso = { tipo: 'passkey', credencialId: cred.id, chavePublica: cred.publicKey };
  } else {
    const chavePrivada = generatePrivateKey();
    const endereco = privateKeyToAccount(chavePrivada).address;
    acesso = { tipo: 'local', credencialId: 'local-' + endereco, chavePrivada, endereco };
  }
  const chaveNova = {
    chaveKit: kit.address,
    credencialId: acesso.credencialId,
    chavePublica: acesso.tipo === 'passkey' ? acesso.chavePublica : acesso.endereco,
    tipo: acesso.tipo,
  };
  const p = await postar<{ termos: TermosRecuperacao; dominio: DominioRecuperacao; desafio: { id: string; desafio: Hex } }>('/api/recuperacao/preparar', chaveNova);
  const assinaturaKit = await kit.signTypedData({ domain: p.dominio, types: TIPOS_RECUPERACAO, primaryType: 'Recuperacao', message: pedidoDosTermos(p.termos) });
  const provaPosse = await assinar(p.desafio.desafio, acesso); // a chave nova, recém-criada neste aparelho
  const r = await postar<SituacaoRecuperacao>('/api/recuperacao', { ...chaveNova, desafioId: p.desafio.id, provaPosse, assinaturaKit, sessao });
  try {
    localStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ id: r.id, acesso } satisfies Pendente));
  } catch {
    /* navegação privada: o pedido segue, mas é preciso manter a aba aberta */
  }
  return r;
}

export async function consultarRecuperacao(id: string) {
  const r = await fetch(`/api/recuperacao/${encodeURIComponent(id)}`, { cache: 'no-store' });
  const dados = await r.json();
  if (!r.ok) throw new ErroApi(dados.erro ?? 'Algo deu errado.', r.status);
  return dados as SituacaoRecuperacao;
}

export const verificarIdentidade = (id: string) => postar<SituacaoRecuperacao>(`/api/recuperacao/${encodeURIComponent(id)}/verificar-identidade`, {});
export const simularPessoaDeConfianca = (id: string) => postar<SituacaoRecuperacao>(`/api/recuperacao/${encodeURIComponent(id)}/pessoa-de-confianca`, {});

/** Troca concluída: este aparelho passa a usar a chave nova e entra na mesma conta. */
export async function entrarComChaveRecuperada(p: Pendente) {
  const d = await postar<{ id: string; desafio: Hex }>('/api/sessao/desafio', {});
  const assinatura = await assinar(d.desafio, p.acesso); // a chave nova, mesmo havendo outras neste aparelho
  await postar('/api/sessao/entrar', { desafioId: d.id, assinatura });
  adotarAcesso(p.acesso);
  esquecerRecuperacao();
}
