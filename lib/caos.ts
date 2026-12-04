// Painel de caos: o avaliador liga falhas e vê o sistema se defender. Tudo acontece no
// banco fictício e no adaptador de rede — nenhuma falha é forjada no resultado final.

import type { Consulta } from './db';

export type ConfigCaos = {
  cenario: 'catalogo-d2' | 'exemplo-guia';
  banco: {
    duplicarWebhook: boolean; // envia o mesmo evento duas vezes, ao mesmo tempo
    foraDeOrdem: boolean; // envia um reenvio antigo depois do evento novo
    valorDivergente: boolean; // paga R$ 0,01 a mais
    assinaturaInvalida: boolean; // webhook forjado (assinatura errada)
    recusarPagamento: boolean; // o banco recusa: nenhum webhook chega
    cobrancaCurta: boolean; // a cobrança vence em 20 segundos
  };
  rede: {
    indisponivel: boolean; // toda tentativa de emissão falha antes de enviar
    quedaAposEnvio: boolean; // a emissão é enviada, mas a resposta se perde (1ª tentativa)
    rejeitar: boolean; // a rede rejeita a emissão
    adulterarTermos: boolean; // alguém dobra a quantidade dos termos já atestados, no caminho até a rede
  };
};

export const CAOS_PADRAO: ConfigCaos = {
  cenario: 'catalogo-d2',
  banco: {
    duplicarWebhook: false,
    foraDeOrdem: false,
    valorDivergente: false,
    assinaturaInvalida: false,
    recusarPagamento: false,
    cobrancaCurta: false,
  },
  rede: { indisponivel: false, quedaAposEnvio: false, rejeitar: false, adulterarTermos: false },
};

export async function lerCaos(q: Consulta, sessao: string | null | undefined): Promise<ConfigCaos> {
  if (!sessao) return CAOS_PADRAO;
  const r = await q.query<{ config: ConfigCaos }>('SELECT config FROM caos WHERE sessao = $1', [sessao]);
  const c = r[0]?.config;
  return c ? { ...CAOS_PADRAO, ...c, banco: { ...CAOS_PADRAO.banco, ...c.banco }, rede: { ...CAOS_PADRAO.rede, ...c.rede } } : CAOS_PADRAO;
}

export async function salvarCaos(q: Consulta, sessao: string, c: ConfigCaos) {
  await q.query(
    `INSERT INTO caos (sessao, config) VALUES ($1, $2)
     ON CONFLICT (sessao) DO UPDATE SET config = EXCLUDED.config, atualizado_em = now()`,
    [sessao, JSON.stringify(c)],
  );
}
