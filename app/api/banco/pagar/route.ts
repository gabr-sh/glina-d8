// Banco Fictício: paga a cobrança e entrega o webhook por HTTP ao nosso endpoint.
import { contexto, ok, origemDa, rota } from '@/lib/http';
import { pagarCobranca, entregaHttp, type Entrega } from '@/lib/servicos/banco-ficticio';
import { receberWebhookPix } from '@/lib/servicos/webhook';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const { txid } = (await req.json()) as { txid?: string };
  if (!txid) throw new ErroNegocio('Cobrança não informada.', 400);
  const ctx = await contexto();
  const http = entregaHttp(`${origemDa(req)}/api/webhooks/pix`);
  // Se a chamada HTTP ao próprio domínio for bloqueada (ex.: proteção de prévia na Vercel),
  // entrega pelo mesmo código, no mesmo processo — mesmas verificações, mesma idempotência.
  const entrega: Entrega = async (corpo, assinatura) => {
    try {
      return await http(corpo, assinatura);
    } catch {
      const r = await receberWebhookPix(ctx, corpo, assinatura);
      return { status: r.status, corpo: r.corpo };
    }
  };
  return ok(await pagarCobranca(ctx, txid, entrega));
});
