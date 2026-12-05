// Máquina de estados do pedido e do resgate. Cobrança, confirmação, emissão e recibo são
// estados separados: a tela de sucesso só existe depois de CONCLUIDO, que só existe
// depois de a rede confirmar a emissão.

import type { Consulta } from './db';

export const ESTADOS_PEDIDO = [
  'AGUARDANDO_CONSENTIMENTO', // pedido criado, texto em português exibido, falta a assinatura
  'AGUARDANDO_PAGAMENTO', // consentimento verificado, KYC ok, cobrança Pix ativa
  'PAGO', // webhook autenticado e válido; emissão ainda não começou
  'EMITINDO', // emissão reivindicada por um processo (trava)
  'EMISSAO_PENDENTE', // rede indisponível: será retomada com reconciliação
  'CONCLUIDO', // rede confirmou a emissão → recibo
  'EXPIRADO', // cobrança venceu sem pagamento válido
  'VALOR_DIVERGENTE', // pagou valor diferente → devolução simulada
  'FALHA_EMISSAO', // rede rejeitou a emissão → devolução simulada, nunca sucesso silencioso
  'RECUSADO', // KYC fictício recusado ou consentimento inválido
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

const TRANSICOES_PEDIDO: Record<EstadoPedido, EstadoPedido[]> = {
  // Só o que o código faz de fato (a tabela e o diagrama dizem a mesma coisa): a expiração acontece a
  // partir de AGUARDANDO_PAGAMENTO, e a retomada de uma emissão pendente passa de novo por EMITINDO.
  AGUARDANDO_CONSENTIMENTO: ['AGUARDANDO_PAGAMENTO', 'RECUSADO'],
  AGUARDANDO_PAGAMENTO: ['PAGO', 'EXPIRADO', 'VALOR_DIVERGENTE'],
  PAGO: ['EMITINDO'],
  EMITINDO: ['CONCLUIDO', 'EMISSAO_PENDENTE', 'FALHA_EMISSAO', 'EMITINDO'],
  EMISSAO_PENDENTE: ['EMITINDO'],
  CONCLUIDO: [],
  EXPIRADO: [],
  VALOR_DIVERGENTE: [],
  FALHA_EMISSAO: [],
  RECUSADO: [],
};

export const ESTADOS_FINAIS: EstadoPedido[] = ['CONCLUIDO', 'EXPIRADO', 'VALOR_DIVERGENTE', 'FALHA_EMISSAO', 'RECUSADO'];

export function podeTransicionar(de: EstadoPedido, para: EstadoPedido) {
  return TRANSICOES_PEDIDO[de].includes(para);
}

export class TransicaoInvalida extends Error {
  constructor(de: string, para: string) {
    super(`Transição inválida: ${de} → ${para}`);
  }
}

/**
 * Muda o estado do pedido só se ele ainda estiver em `de` (compare-and-set) e registra o evento.
 * Retorna false se outro processo já mudou o estado — quem chama decide o que fazer.
 */
export async function transicionarPedido(
  q: Consulta,
  pedidoId: string,
  de: EstadoPedido,
  para: EstadoPedido,
  campos: Record<string, unknown> = {},
  detalhe: Record<string, unknown> = {},
): Promise<boolean> {
  if (!podeTransicionar(de, para)) throw new TransicaoInvalida(de, para);
  const chaves = Object.keys(campos);
  const sets = chaves.map((k, i) => `${k} = $${i + 3}`);
  const r = await q.query<{ sessao_demo: string | null }>(
    `UPDATE pedidos SET estado = $2, atualizado_em = now()${sets.length ? ', ' + sets.join(', ') : ''}
     WHERE id = $1 AND estado = '${de}' RETURNING sessao_demo`,
    [pedidoId, para, ...chaves.map((k) => campos[k])],
  );
  if (!r.length) return false;
  await registrarEvento(q, { pedidoId, sessao: r[0].sessao_demo, tipo: 'transicao', de, para, detalhe });
  return true;
}

export async function registrarEvento(
  q: Consulta,
  e: {
    pedidoId?: string | null;
    resgateId?: string | null;
    sessao?: string | null;
    tipo: string;
    de?: string | null;
    para?: string | null;
    detalhe?: Record<string, unknown>;
  },
) {
  await q.query(
    `INSERT INTO eventos (pedido_id, resgate_id, sessao_demo, tipo, de_estado, para_estado, detalhe)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [e.pedidoId ?? null, e.resgateId ?? null, e.sessao ?? null, e.tipo, e.de ?? null, e.para ?? null, JSON.stringify(e.detalhe ?? {})],
  );
}

/** Frases em português comum para cada estado (o que o investidor vê). */
export const MENSAGEM_ESTADO: Record<EstadoPedido, string> = {
  AGUARDANDO_CONSENTIMENTO: 'Aguardando sua confirmação',
  AGUARDANDO_PAGAMENTO: 'Aguardando o Pix',
  PAGO: 'Pix recebido',
  EMITINDO: 'Registrando suas cotas',
  EMISSAO_PENDENTE: 'Registro demorando um pouco mais. Seu dinheiro está protegido.',
  CONCLUIDO: 'Cotas registradas em seu nome',
  EXPIRADO: 'O Pix não foi confirmado a tempo. Nada foi cobrado.',
  VALOR_DIVERGENTE: 'O valor pago foi diferente do combinado. Devolvemos o Pix.',
  FALHA_EMISSAO: 'Não conseguimos registrar suas cotas. Devolvemos o Pix.',
  RECUSADO: 'Não foi possível concluir este pedido.',
};

export const ESTADOS_RESGATE = [
  'AGUARDANDO_AUTORIZACAO',
  'AUTORIZADO', // assinatura do cotista recebida, ordem enviada à rede
  'VERIFICANDO', // custódia validando o evento
  'PAGO', // custódia liberou o Pix de volta
  'RECUSADO', // custódia recusou (registro inválido)
  'FALHOU',
] as const;
export type EstadoResgate = (typeof ESTADOS_RESGATE)[number];
