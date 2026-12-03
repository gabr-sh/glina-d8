// "Desistir (nada foi cobrado)": encerra a cobrança Pix na hora.
import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { desistirDoPix, visaoPedido } from '@/lib/servicos/pedidos';

export const POST = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const pedido = await desistirDoPix(ctx, { usuario, pedidoId: id });
  return ok(visaoPedido(pedido, (tx) => ctx.rede.linkTransacao(tx)));
});
