'use client';

// Acesso do investidor, no navegador.
// - Passkey: criada com Face ID / Touch ID / Windows Hello. A chave privada nunca sai do aparelho
//   (no iPhone, fica no Chaves do iCloud e acompanha a pessoa num aparelho novo).
// - Modo sem biometria (só demonstração): uma chave guardada neste navegador, para quem avalia
//   num computador sem leitor biométrico. Fica claramente identificado na tela.
// - E-mail (teste): o mesmo modo sem biometria, com um e-mail fictício @gmail.com como rótulo.
//   Pedido da mentoria, para o jurado testar sem Face ID. A tela explica por que o padrão é o rosto.

import { WebAuthnP256, Signature } from 'ox';
import type { Hex } from 'viem';
import { createWebAuthnCredential } from 'viem/account-abstraction';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { AssinaturaCliente } from '../autenticacao';

const CHAVE = 'glina-acesso-v1';

export type AcessoLocal =
  | { tipo: 'passkey'; credencialId: string; chavePublica: Hex }
  | { tipo: 'local'; credencialId: string; chavePrivada: Hex; endereco: Hex; email?: string };

/** Mesmo formato que o servidor aceita (lib/servicos/usuarios.ts → EMAIL_DE_TESTE). */
export const EMAIL_DE_TESTE = /^[a-z0-9._%+-]{1,64}@gmail\.com$/i;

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

/** Cria a passkey (um toque no Face ID) e registra a chave pública no servidor. */
export async function criarAcessoComBiometria(sessao?: string | null) {
  const cred = await createWebAuthnCredential({
    name: 'Investidor Glina',
    rp: { id: window.location.hostname, name: 'Glina' },
  });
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

/** Acesso de teste por e-mail: nada é enviado ao endereço; ele só identifica o acesso na demonstração. */
export async function criarAcessoPorEmail(email: string, sessao?: string | null) {
  const limpo = email.trim().toLowerCase();
  if (!EMAIL_DE_TESTE.test(limpo)) throw new ErroApi('Use um e-mail que termine em @gmail.com. Pode ser inventado.', 400, 'email_invalido');
  return criarAcessoSemBiometria(sessao, limpo);
}
