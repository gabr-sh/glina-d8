import { contexto, ok, rota } from '@/lib/http';
import { painelDaSessao } from '@/lib/servicos/painel';

export const GET = rota(async (_req: Request, { params }: { params: Promise<{ sessao: string }> }) => {
  const { sessao } = await params;
  const ctx = await contexto();
  return ok(await painelDaSessao(ctx, sessao.slice(0, 12)));
});
