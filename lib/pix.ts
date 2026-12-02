// Pix simulado, modelado a partir da especificação pública da API Pix do Banco Central
// (github.com/bacen/pix-api, versão 2.x consultada em 01/12/2026: recursos /cob e webhook).
// Nada aqui toca o arranjo Pix real. O QR gerado é explicitamente inválido como pagamento.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALFANUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function aleatorio(n: number, alfabeto = ALFANUM) {
  const bytes = randomBytes(n);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('');
}

/** txid: 26 a 35 caracteres alfanuméricos (regra da API Pix para cobrança imediata). */
export function gerarTxid() {
  return 'DEMO' + aleatorio(28);
}

export const TXID_VALIDO = /^[a-zA-Z0-9]{26,35}$/;

/**
 * endToEndId no formato do Pix: E + ISPB (8) + AAAAMMDDHHmm (12) + 11 caracteres = 32.
 * Usamos o ISPB fictício 99999999 do "Banco Fictício".
 */
export function gerarEndToEndId(agora = new Date()) {
  const p = (n: number, t = 2) => String(n).padStart(t, '0');
  const data = `${agora.getUTCFullYear()}${p(agora.getUTCMonth() + 1)}${p(agora.getUTCDate())}${p(agora.getUTCHours())}${p(agora.getUTCMinutes())}`;
  return `E99999999${data}${aleatorio(11, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')}`;
}

/** Cobrança imediata (formato inspirado em PUT /cob/{txid}). */
export type Cobranca = {
  txid: string;
  calendario: { criacao: string; expiracao: number };
  status: 'ATIVA' | 'CONCLUIDA' | 'REMOVIDA_PELO_PSP';
  valor: { original: string };
  chave: string;
  solicitacaoPagador: string;
};

export function montarCobranca(txid: string, valorCentavos: number, expiracaoSegundos: number, codigo: string): Cobranca {
  return {
    txid,
    calendario: { criacao: new Date().toISOString(), expiracao: expiracaoSegundos },
    status: 'ATIVA',
    valor: { original: centavosParaPix(valorCentavos) },
    chave: 'DEMO-SEM-CHAVE-REAL',
    solicitacaoPagador: `Glina DEMO · pedido ${codigo}`,
  };
}

/**
 * "Copia e cola" de demonstração. Não segue o BR Code de propósito: nenhum app de banco real
 * consegue pagar isto, e o texto diz isso explicitamente.
 */
export function copiaEColaDemo(txid: string, valorCentavos: number) {
  return `DEMONSTRACAO-SEM-VALOR|GLINA-HACKLAB|txid=${txid}|valor=${centavosParaPix(valorCentavos)}|NAO-E-UM-PIX-REAL`;
}

export const centavosParaPix = (c: number) => (c / 100).toFixed(2);
export function pixParaCentavos(v: string) {
  if (!/^\d{1,10}\.\d{2}$/.test(v)) throw new Error('valor em formato inválido');
  const [i, f] = v.split('.');
  return Number(i) * 100 + Number(f);
}

/** Corpo do webhook Pix (formato do callback POST {webhookUrl}/pix da API Pix). */
export type CorpoWebhookPix = {
  pix: Array<{ endToEndId: string; txid: string; valor: string; horario: string; infoPagador?: string }>;
};

// ───────────── Autenticação do webhook ─────────────
// O PSP real autentica por mTLS. No simulador, deixamos a autenticação explícita e testável:
// cabeçalho  x-pix-assinatura: t=<unix>,v1=<HMAC-SHA256(segredo, `${t}.${corpo}`)>
// e janela de 5 minutos contra reenvio de mensagens antigas capturadas.

export const CABECALHO_ASSINATURA = 'x-pix-assinatura';
export const JANELA_ASSINATURA_SEGUNDOS = 300;

export function assinarWebhook(corpo: string, segredo: string, t = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac('sha256', segredo).update(`${t}.${corpo}`).digest('hex');
  return `t=${t},v1=${v1}`;
}

export type ResultadoAssinatura = { ok: true } | { ok: false; motivo: string };

export function verificarAssinaturaWebhook(
  corpo: string,
  cabecalho: string | null,
  segredo: string,
  agora = Math.floor(Date.now() / 1000),
): ResultadoAssinatura {
  if (!cabecalho) return { ok: false, motivo: 'assinatura ausente' };
  const partes = Object.fromEntries(cabecalho.split(',').map((p) => p.trim().split('=') as [string, string]));
  const t = Number(partes.t);
  if (!Number.isFinite(t) || !partes.v1) return { ok: false, motivo: 'assinatura malformada' };
  if (Math.abs(agora - t) > JANELA_ASSINATURA_SEGUNDOS) return { ok: false, motivo: 'assinatura fora da janela de tempo' };
  const esperado = Buffer.from(createHmac('sha256', segredo).update(`${t}.${corpo}`).digest('hex'), 'hex');
  const recebido = Buffer.from(partes.v1, 'hex');
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) {
    return { ok: false, motivo: 'assinatura não confere' };
  }
  return { ok: true };
}
