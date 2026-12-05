// Verificação no servidor das assinaturas feitas com a passkey (Face ID / Touch ID / Windows Hello).
// O navegador assina um desafio criado pelo servidor; o servidor confere com a chave pública salva.
// Sem segredo compartilhado, sem senha, sem frase de recuperação.

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PublicKey, Signature, WebAuthnP256, Hex } from 'ox';
import { recoverAddress } from 'viem';
import type { Consulta } from './db';
import { config } from './config';

export type AssinaturaCliente = {
  /** 'passkey' = WebAuthn; 'local' = chave guardada no navegador (modo sem biometria, só demo). */
  tipo: 'passkey' | 'local';
  credencialId?: string;
  assinatura: Hex.Hex;
  metadata?: WebAuthnP256.SignMetadata;
};

export const novoId = (prefixo = '') => prefixo + randomBytes(12).toString('base64url');

/**
 * Desafio = SHA-256(texto que a pessoa leu ‖ número único do servidor).
 * Assim a assinatura prova que ESTE texto foi aprovado, uma única vez.
 */
export function calcularDesafio(texto: string, nonce: string): Hex.Hex {
  return ('0x' + createHash('sha256').update(texto, 'utf8').update(nonce, 'utf8').digest('hex')) as Hex.Hex;
}

export async function criarDesafio(
  q: Consulta,
  finalidade: 'consentimento' | 'resgate' | 'entrada' | 'conta' | 'recuperacao',
  texto: string,
  usuarioId: string | null,
  referencia: string | null,
  validadeSegundos = 300,
) {
  const id = novoId('dsf_');
  const nonce = randomBytes(16).toString('hex');
  const desafio = calcularDesafio(texto, nonce);
  await q.query(
    `INSERT INTO desafios (id, usuario_id, finalidade, referencia, desafio, expira_em)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' seconds')::interval)`,
    [id, usuarioId, finalidade, referencia, desafio, String(validadeSegundos)],
  );
  return { id, desafio };
}

/** Consome o desafio (uso único). Retorna o desafio ou null se expirado/já usado/inexistente. */
export async function consumirDesafio(q: Consulta, id: string, finalidade: string, referencia: string | null) {
  const r = await q.query<{ desafio: string; usuario_id: string | null }>(
    `UPDATE desafios SET usado_em = now()
     WHERE id = $1 AND finalidade = $2 AND usado_em IS NULL AND expira_em > now()
       AND (referencia IS NOT DISTINCT FROM $3)
     RETURNING desafio, usuario_id`,
    [id, finalidade, referencia],
  );
  return r[0] ?? null;
}

export async function verificarAssinatura(
  desafio: Hex.Hex,
  chavePublica: string,
  a: AssinaturaCliente,
  origemEsperada?: string,
): Promise<boolean> {
  try {
    if (a.tipo === 'local') {
      // Modo sem biometria: chave guardada no navegador. `chavePublica` é o endereço dela.
      const quem = await recoverAddress({ hash: desafio, signature: a.assinatura });
      return quem.toLowerCase() === chavePublica.toLowerCase();
    }
    const publicKey = PublicKey.fromHex(chavePublica as Hex.Hex);
    const signature = Signature.fromHex(a.assinatura);
    if (!a.metadata) return false;
    const origens = config.origensPermitidas ?? (origemEsperada ? [origemEsperada] : undefined);
    return WebAuthnP256.verify({ challenge: desafio, publicKey, signature, metadata: a.metadata, origin: origens });
  } catch {
    return false;
  }
}

// ───────────── Sessão (cookie assinado, sem estado no servidor) ─────────────

export const COOKIE_SESSAO = 'glina_sessao';
const VALIDADE_SESSAO_S = 60 * 60 * 24 * 30;

export function emitirSessao(usuarioId: string) {
  const agora = Math.floor(Date.now() / 1000);
  const corpo = Buffer.from(JSON.stringify({ u: usuarioId, iat: agora, exp: agora + VALIDADE_SESSAO_S })).toString('base64url');
  const mac = createHmac('sha256', config.segredoSessao).update(corpo).digest('base64url');
  return { valor: `${corpo}.${mac}`, maxAge: VALIDADE_SESSAO_S };
}

export function lerSessao(valor: string | undefined): string | null {
  return lerSessaoCompleta(valor)?.u ?? null;
}

/** Sessão com a hora de emissão: depois de uma recuperação, as sessões antigas deixam de valer. */
export function lerSessaoCompleta(valor: string | undefined): { u: string; iat: number } | null {
  if (!valor) return null;
  const [corpo, mac] = valor.split('.');
  if (!corpo || !mac) return null;
  const esperado = createHmac('sha256', config.segredoSessao).update(corpo).digest();
  const recebido = Buffer.from(mac, 'base64url');
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return null;
  const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString()) as { u: string; exp: number; iat?: number };
  return dados.exp > Date.now() / 1000 ? { u: dados.u, iat: dados.iat ?? 0 } : null;
}
