// Consulta de status. Também é o "motor" da reconciliação: se a emissão ficou pendente
// ou parada, a consulta agenda uma nova tentativa (que sempre reconcilia antes de emitir).
import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { buscarPedido, expirarSeVencido, precisaProcessarEmissao, visaoPedido } from '@/lib/servicos/pedidos';
import { processarEmissao } from '@/lib/servicos/emissao';
import { avancarLiquidacao, precisaAvancarLiquidacao, situacaoLiquidacao } from '@/lib/servicos/liquidacao';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  let pedido = await buscarPedido(ctx.db, id);
  if (!pedido || pedido.usuario_id !== usuario.id) throw new ErroNegocio('Pedido não encontrado.', 404);
  if (await expirarSeVencido(ctx.db, pedido)) pedido = (await buscarPedido(ctx.db, id))!;
  if (precisaProcessarEmissao(pedido)) ctx.agendar(() => processarEmissao(ctx, id));
  if (precisaAvancarLiquidacao(pedido)) ctx.agendar(() => avancarLiquidacao(ctx, id));
  return ok({ ...visaoPedido(pedido, (tx) => ctx.rede.linkTransacao(tx)), liquidacao: await situacaoLiquidacao(ctx.db, id) });
});
