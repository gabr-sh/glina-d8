// Repasse seguro para o endpoint do Coinbase CDP (bundler + paymaster).
// A URL do CDP contém a chave e fica só no servidor (variável CDP_RPC_URL na Vercel),
// nunca no navegador nem no repositório público.

import { NextResponse } from 'next/server';

const METODOS_PERMITIDOS = /^(eth_|pm_)/;

type ChamadaRpc = { method?: unknown };

export async function POST(req: Request) {
  const url = process.env.CDP_RPC_URL;
  if (!url) {
    return NextResponse.json({ error: 'CDP_RPC_URL não configurada na Vercel.' }, { status: 500 });
  }

  const corpo = await req.text();
  let chamadas: ChamadaRpc[];
  try {
    const dados = JSON.parse(corpo) as ChamadaRpc | ChamadaRpc[];
    chamadas = Array.isArray(dados) ? dados : [dados];
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const todasPermitidas = chamadas.every(
    (c) => typeof c.method === 'string' && METODOS_PERMITIDOS.test(c.method),
  );
  if (!todasPermitidas) {
    return NextResponse.json({ error: 'Método não permitido.' }, { status: 403 });
  }

  const resposta = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: corpo,
  });

  return new NextResponse(await resposta.text(), {
    status: resposta.status,
    headers: { 'content-type': 'application/json' },
  });
}
