// Kit de emergência: a chave do guardião A, guardada pela própria pessoa, fora do celular.
//
// O kit é um link para "Perdi meu celular" com a chave na parte depois do # (essa parte nunca vai ao
// servidor). O link vira um QR numa página para imprimir ou salvar em PDF: a câmera do celular novo
// abre o link direto, e no PDF o link também funciona com um toque. Nada de código para copiar à mão.
//
// Com PIN (6 dígitos, opcional), a chave vai cifrada: quem achar a folha perdida não usa o kit sem o
// PIN. A cifra é AES-GCM com chave derivada do PIN por PBKDF2 (muitas rodadas, para encarecer
// tentativas). Mesmo sem PIN, o kit sozinho não move nada: ele só abre o pedido, que ainda precisa da
// confirmação da Glina, de uma espera e pode ser cancelado por quem ainda tem acesso à conta.
//
// Formatos: "g1.<chave>" (sem PIN) e "g1p.<sal‖iv‖cifra>" (com PIN), em base64url.

import type { Hex } from 'viem';

const RODADAS = 210_000;
const PREFIXO = 'g1.';
const PREFIXO_PIN = 'g1p.';

const paraB64 = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const deB64 = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const deHex = (h: string) => Uint8Array.from(h.replace(/^0x/, '').match(/../g)!.map((x) => parseInt(x, 16)));
const paraHex = (b: Uint8Array) => ('0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')) as Hex;

export const pinValido = (pin: string) => /^\d{6}$/.test(pin);

async function chaveDoPin(pin: string, sal: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal as BufferSource, iterations: RODADAS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Embala a chave do kit (32 bytes), cifrada se houver PIN. */
export async function embalarKit(chavePrivada: Hex, pin?: string): Promise<string> {
  const bytes = deHex(chavePrivada);
  if (bytes.length !== 32) throw new Error('chave do kit em formato inesperado');
  if (!pin) return PREFIXO + paraB64(bytes);
  if (!pinValido(pin)) throw new Error('O PIN tem 6 números.');
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifra = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveDoPin(pin, sal), bytes));
  const tudo = new Uint8Array(sal.length + iv.length + cifra.length);
  tudo.set(sal, 0);
  tudo.set(iv, sal.length);
  tudo.set(cifra, sal.length + iv.length);
  return PREFIXO_PIN + paraB64(tudo);
}

export const kitPedePin = (kit: string) => kit.startsWith(PREFIXO_PIN);
export const pareceKit = (kit: string) => /^g1p?\.[A-Za-z0-9_-]{40,}$/.test(kit);

export class PinErrado extends Error {}

/** Abre o kit e devolve a chave. Com PIN errado, lança PinErrado. */
export async function abrirKit(kit: string, pin?: string): Promise<Hex> {
  if (kit.startsWith(PREFIXO)) {
    const b = deB64(kit.slice(PREFIXO.length));
    if (b.length !== 32) throw new Error('kit em formato inesperado');
    return paraHex(b);
  }
  if (!kit.startsWith(PREFIXO_PIN)) throw new Error('kit em formato inesperado');
  if (!pin || !pinValido(pin)) throw new PinErrado('O PIN tem 6 números.');
  const tudo = deB64(kit.slice(PREFIXO_PIN.length));
  const sal = tudo.slice(0, 16);
  const iv = tudo.slice(16, 28);
  try {
    const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await chaveDoPin(pin, sal), tudo.slice(28)));
    if (claro.length !== 32) throw new Error('kit em formato inesperado');
    return paraHex(claro);
  } catch {
    throw new PinErrado('PIN incorreto.');
  }
}

/** O link do kit: abre "Perdi meu celular" já com o kit (a chave vai depois do #, fora do servidor). */
export const linkDoKit = (kit: string, origem: string) => `${origem}/app/recuperar#kit=${kit}`;

/** Lê o kit do endereço da página (#kit=...). */
export function kitDoEndereco(hash: string): string | null {
  const m = /(?:^#|&)kit=([^&]+)/.exec(hash);
  return m && pareceKit(m[1]) ? m[1] : null;
}

/** Kit do formato antigo (arquivo .txt de antes da recuperação segura): ainda vale até gerar o novo. */
export function chaveDoKitAntigo(texto: string): Hex | null {
  const m = /Chave:\s*(0x[0-9a-fA-F]{64})\b/.exec(texto);
  return m ? (m[1].toLowerCase() as Hex) : null;
}
