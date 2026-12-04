// Passo 2: a prova de que a própria conta autorizou (assinatura na simulada; operação na rede real).
import { contexto, exigirUsuario, ok, origemDa, rota } from '@/lib/http';
import { confirmarMudanca, type Mudanca, type Prova } from '@/lib/servicos/recuperacao';
import type { AssinaturaCliente } from '@/lib/autenticacao';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const corpo = (await req.json()) as { mudanca: Mudanca } & Partial<{ desafioId: string; assinatura: AssinaturaCliente; txHash: string }>;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  let prova: Prova;
  if (typeof corpo.txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(corpo.txHash)) prova = { txHash: corpo.txHash };
  else if (corpo.desafioId && corpo.assinatura) prova = { desafioId: corpo.desafioId, assinatura: corpo.assinatura };
  else throw new ErroNegocio('Falta a autorização da conta.', 400);
  return ok(await confirmarMudanca(ctx, usuario, corpo.mudanca, prova, origemDa(req)));
});
