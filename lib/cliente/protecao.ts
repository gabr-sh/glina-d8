'use client';

// Glina Recovery no app: outro aparelho, recuperação de emergência e "perdi meu celular".
// Toda mudança na conta é autorizada por uma chave da própria conta (este aparelho).

import type { Address, Hex } from 'viem';
import { createWebAuthnCredential } from 'viem/account-abstraction';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { adotarAcesso, assinar, lerAcesso, postar, ErroApi, type AcessoLocal } from './acesso';
import { EMAIL_DE_TESTE, normalizarEmail } from '../emailDeTeste';
import { chaveDoAparelho } from './aparelho';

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
 * Ativa a recuperação de emergência. A chave de emergência nasce aqui e só a pessoa a guarda
 * (o servidor recebe apenas o endereço dela). Devolve o texto do "kit" para salvar ou imprimir.
 */
export async function ativarRecuperacao() {
  const chavePrivada = generatePrivateKey();
  const endereco = privateKeyToAccount(chavePrivada).address;
  await mudarConta({ tipo: 'ativar', chaveEmergencia: endereco });
  const kit =
    `KIT DE EMERGÊNCIA GLINA (demonstração, rede de teste)\n\n` +
    `Guarde este arquivo longe do celular (impresso ou num pendrive). Ele é uma das 3 aprovações\n` +
    `possíveis para recuperar sua conta se você perder todas as suas chaves. Sozinho, não move cotas.\n\n` +
    `Endereço da chave: ${endereco}\nChave: ${chavePrivada}\n`;
  return { endereco, kit };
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

/** Cria a chave nova neste aparelho e abre o pedido para a conta informada (e-mail ou endereço). */
export async function pedirRecuperacao(identificador: string, comBiometria: boolean, sessao?: string | null) {
  const ident = identificador.includes('@') ? normalizarEmail(identificador) : identificador.trim();
  if (ident.includes('@') ? !EMAIL_DE_TESTE.test(ident) : !/^0x[0-9a-fA-F]{40}$/.test(ident)) {
    throw new ErroApi('Informe o e-mail de teste da conta ou o endereço dela (0x…).', 400);
  }
  let acesso: AcessoLocal;
  if (comBiometria) {
    const cred = await createWebAuthnCredential({ name: 'Investidor Glina', rp: { id: window.location.hostname, name: 'Glina' } });
    acesso = { tipo: 'passkey', credencialId: cred.id, chavePublica: cred.publicKey };
  } else {
    const chavePrivada = generatePrivateKey();
    const endereco = privateKeyToAccount(chavePrivada).address;
    const email = ident.includes('@') ? ident : undefined;
    acesso = { tipo: 'local', credencialId: (email ? 'email-' : 'local-') + endereco, chavePrivada, endereco, email };
  }
  const r = await postar<SituacaoRecuperacao>('/api/recuperacao', {
    identificador: ident,
    credencialId: acesso.credencialId,
    chavePublica: acesso.tipo === 'passkey' ? acesso.chavePublica : acesso.endereco,
    tipo: acesso.tipo,
    sessao,
  });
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
