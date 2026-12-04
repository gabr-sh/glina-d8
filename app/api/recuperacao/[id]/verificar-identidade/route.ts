// Guardião C · Verificação Glina. Na demonstração a conferência de identidade é simulada;
// no produto, selfie com prova de vida + documento comparados com o cadastro.
import { contexto, ok, rota } from '@/lib/http';
import { verificarIdentidade } from '@/lib/servicos/recuperacao';

export const POST = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  return ok(await verificarIdentidade(ctx, id));
});
