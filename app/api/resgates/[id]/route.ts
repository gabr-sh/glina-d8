import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { visaoResgate } from '@/lib/servicos/resgates';

export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  return ok(await visaoResgate(ctx, id, usuario));
});
