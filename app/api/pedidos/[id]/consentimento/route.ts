import type { AssinaturaCliente } from '@/lib/autenticacao';
import { contexto, exigirUsuario, ok, origemDa, rota } from '@/lib/http';
import { confirmarConsentimento, visaoPedido } from '@/lib/servicos/pedidos';

export const POST = rota(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const corpo = (await req.json()) as { desafioId: string; assinatura: AssinaturaCliente };
  const pedido = await confirmarConsentimento(ctx, {
    usuario,
    pedidoId: id,
    desafioId: corpo.desafioId,
    assinatura: corpo.assinatura,
    origem: origemDa(req),
  });
  return ok(visaoPedido(pedido, (tx) => ctx.rede.linkTransacao(tx)));
});
