'use client';

// Acesso do investidor, no navegador.
// - Passkey: criada com Face ID / Touch ID / Windows Hello. A chave privada nunca sai do aparelho
//   (no iPhone, fica no Chaves do iCloud e acompanha a pessoa num aparelho novo).
// - Modo sem biometria (só demonstração): uma chave guardada neste navegador, para quem avalia
//   num computador sem leitor biométrico. Fica claramente identificado na tela.
// - E-mail (teste): o mesmo modo sem biometria, com qualquer e-mail (pode ser inventado) como nome
//   da conta. Pedido da mentoria, para o jurado testar sem Face ID. A tela explica por que o padrão
//   é o rosto. Cada e-mail tem a sua chave guardada aqui; voltar com o mesmo e-mail volta à mesma conta.

import { WebAuthnP256, Signature } from 'ox';
import type { Hex } from 'viem';
import { createWebAuthnCredential } from 'viem/account-abstraction';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { AssinaturaCliente } from '../autenticacao';
import { EMAIL_DE_TESTE, normalizarEmail } from '../emailDeTeste';
import { aparelhoDoEnsaio, chaveDoAparelho } from './aparelho';

const CHAVE = chaveDoAparelho('glina-acesso-v1');
/** Chaves dos acessos por e-mail deste navegador, por endereço. A "atual" continua em CHAVE. */
const CHAVE_EMAILS = chaveDoAparelho('glina-acessos-email-v1');

export type AcessoLocal =
  | { tipo: 'passkey'; credencialId: string; chavePublica: Hex }
  | { tipo: 'local'; credencialId: string; chavePrivada: Hex; endereco: Hex; email?: string };

export { EMAIL_DE_TESTE };

export function lerAcesso(): AcessoLocal | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v ? (JSON.parse(v) as AcessoLocal) : null;
  } catch {
    return null;
  }
}

function salvarAcesso(a: AcessoLocal) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(a));
  } catch {
    /* navegação privada: segue sem lembrar neste aparelho */
  }
}

export function esquecerAcesso() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* nada */
  }
}

export async function biometriaDisponivel() {
  if (aparelhoDoEnsaio()) return false; // ensaio do palco: chave de teste, sem pedir o rosto
  try {
    return (
      typeof window !== 'undefined' &&
      !!window.PublicKeyCredential &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

async function postar<T>(url: string, corpo: unknown): Promise<T> {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroApi((dados as { erro?: string }).erro ?? 'Algo deu errado.', r.status, (dados as { codigo?: string }).codigo);
  return dados as T;
}

export class ErroApi extends Error {
  constructor(
    message: string,
    public status: number,
    public codigo?: string,
  ) {
    super(message);
  }
}

/**
 * Cria uma passkey NOVA, que nunca substitui outra já salva no aparelho. O Chaves do iCloud e o
 * Gerenciador de Senhas do Google trocam a passkey antiga quando a nova tem o mesmo usuário (mesmo
 * user.id no mesmo site). Sem um id próprio, a biblioteca deriva o id do nome; com o nome fixo
 * "Investidor Glina", criar um acesso numa aba anônima apagava a passkey da conta que tinha as cotas.
 * Por isso cada passkey ganha um id aleatório e um nome com data, que aparece no seletor do aparelho.
 */
export function novaPasskey(rotulo?: string) {
  const quando = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const name = `Investidor Glina${rotulo ? ' · ' + rotulo : ''} · ${quando}`;
  return createWebAuthnCredential({
    name,
    rp: { id: window.location.hostname, name: 'Glina' },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name },
  });
}

/** Cria a passkey (um toque no Face ID) e registra a chave pública no servidor. */
export async function criarAcessoComBiometria(sessao?: string | null) {
  const cred = await novaPasskey();
  const acesso: AcessoLocal = { tipo: 'passkey', credencialId: cred.id, chavePublica: cred.publicKey };
  await postar('/api/sessao/registrar', { credencialId: cred.id, chavePublica: cred.publicKey, tipo: 'passkey', sessao });
  salvarAcesso(acesso);
  return acesso;
}

export async function criarAcessoSemBiometria(sessao?: string | null, email?: string) {
  const chavePrivada = generatePrivateKey();
  const conta = privateKeyToAccount(chavePrivada);
  const acesso: AcessoLocal = { tipo: 'local', credencialId: (email ? 'email-' : 'local-') + conta.address, chavePrivada, endereco: conta.address, email };
  await postar('/api/sessao/registrar', { credencialId: acesso.credencialId, chavePublica: conta.address, tipo: 'local', email, sessao });
  salvarAcesso(acesso);
  return acesso;
}

/** Assina o desafio do servidor (que é o resumo do texto em português que a pessoa leu). */
export async function assinar(desafio: Hex, acesso: AcessoLocal | null = lerAcesso()): Promise<AssinaturaCliente> {
  if (acesso?.tipo === 'local') {
    const conta = privateKeyToAccount(acesso.chavePrivada);
    return { tipo: 'local', credencialId: acesso.credencialId, assinatura: await conta.sign({ hash: desafio }) };
  }
  const r = await WebAuthnP256.sign({
    challenge: desafio,
    credentialId: acesso?.tipo === 'passkey' ? acesso.credencialId : undefined,
    rpId: window.location.hostname,
  });
  return { tipo: 'passkey', credencialId: r.id, assinatura: Signature.toHex(r.signature), metadata: r.metadata };
}

/** Entrar de novo (inclusive num aparelho novo com a mesma conta Apple/Google). */
export async function entrar() {
  const local = lerAcesso();
  const d = await postar<{ id: string; desafio: Hex }>('/api/sessao/desafio', {});
  const assinatura = await assinar(d.desafio, local?.tipo === 'local' ? local : null);
  await postar('/api/sessao/entrar', { desafioId: d.id, assinatura });
  return assinatura.credencialId;
}

export { postar };

type AcessoPorEmail = Extract<AcessoLocal, { tipo: 'local' }>;

function acessosPorEmail(): Record<string, AcessoPorEmail> {
  try {
    const v = localStorage.getItem(CHAVE_EMAILS);
    return v ? (JSON.parse(v) as Record<string, AcessoPorEmail>) : {};
  } catch {
    return {};
  }
}

function guardarAcessoDoEmail(email: string, acesso: AcessoPorEmail) {
  try {
    localStorage.setItem(CHAVE_EMAILS, JSON.stringify({ ...acessosPorEmail(), [email]: acesso }));
  } catch {
    /* navegação privada: o acesso vale só até fechar a aba */
  }
}

/**
 * Acesso de teste por e-mail. Nada é enviado ao endereço: ele só dá nome à conta.
 *
 * Um e-mail = uma conta. Se este navegador já tem a chave daquele e-mail, a pessoa entra de novo
 * com ela (mesmas cotas, mesmos comprovantes); senão, nasce uma chave e uma conta novas. Trocar de
 * e-mail não apaga a chave do anterior, então dá para alternar entre contas de teste.
 *
 * Limite assumido: a chave fica neste navegador. O mesmo e-mail em outro aparelho vira outra conta,
 * porque o servidor nunca guarda a chave privada (se guardasse, a Glina poderia agir pelo cliente).
 */
export async function criarAcessoPorEmail(email: string, sessao?: string | null): Promise<{ acesso: AcessoPorEmail; voltou: boolean }> {
  const limpo = normalizarEmail(email);
  if (!EMAIL_DE_TESTE.test(limpo)) throw new ErroApi('Confira o e-mail: falta algo como nome@exemplo.com.', 400, 'email_invalido');

  // Também vale o acesso atual, se ele já é desse e-mail (contas criadas antes desta mudança).
  const atual = lerAcesso();
  const conhecido = acessosPorEmail()[limpo] ?? (atual?.tipo === 'local' && atual.email === limpo ? atual : undefined);
  if (conhecido) {
    salvarAcesso(conhecido);
    try {
      await entrar();
      guardarAcessoDoEmail(limpo, conhecido);
      return { acesso: conhecido, voltou: true };
    } catch {
      // O servidor não conhece mais essa chave (ex.: banco local zerado). Segue como conta nova.
    }
  }
  const novo = (await criarAcessoSemBiometria(sessao, limpo)) as AcessoPorEmail;
  guardarAcessoDoEmail(limpo, novo);
  return { acesso: novo, voltou: false };
}

/**
 * Passa a usar uma chave nova neste aparelho (a que entrou por uma recuperação de acesso).
 * No acesso por e-mail, o e-mail passa a apontar para ela.
 */
export function adotarAcesso(a: AcessoLocal) {
  salvarAcesso(a);
  if (a.tipo === 'local' && a.email) guardarAcessoDoEmail(a.email, a);
}
