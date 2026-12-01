// Endpoint do webhook Pix (formato do callback da API Pix do Banco Central).
// Responde imediatamente; a emissão das cotas roda depois da resposta (after).
import { NextResponse } from 'next/server';
import { contexto, rota } from '@/lib/http';
import { receberWebhookPix } from '@/lib/servicos/webhook';
import { CABECALHO_ASSINATURA } from '@/lib/pix';

export const maxDuration = 60;

export const POST = rota(async (req: Request) => {
  const ctx = await contexto();
  const bruto = await req.text();
  const r = await receberWebhookPix(ctx, bruto, req.headers.get(CABECALHO_ASSINATURA));
  return NextResponse.json(r.corpo, { status: r.status });
});
