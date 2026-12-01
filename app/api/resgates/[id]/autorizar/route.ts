import type { AssinaturaCliente } from '@/lib/autenticacao';
import { contexto, exigirUsuario, ok, origemDa, rota } from '@/lib/http';
import { autorizarResgate, confirmarResgateEnviado } from '@/lib/servicos/resgates';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const corpo = (await req.json()) as { desafioId?: string; assinatura?: AssinaturaCliente; txHash?: string };
  if (corpo.txHash) {
    if (!/^0x[0-9a-fA-F]{64}$/.test(corpo.txHash)) throw new ErroNegocio('Identificador inválido.', 400);
    await confirmarResgateEnviado(ctx, { usuario, resgateId: id, txHash: corpo.txHash });
  } else if (corpo.desafioId && corpo.assinatura) {
    await autorizarResgate(ctx, { usuario, resgateId: id, desafioId: corpo.desafioId, assinatura: corpo.assinatura, origem: origemDa(req) });
  } else {
    throw new ErroNegocio('Autorização incompleta.', 400);
  }
  return ok({ id });
});
