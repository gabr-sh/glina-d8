import { contexto, ok, rota } from '@/lib/http';
import { placar } from '@/lib/servicos/painel';

export const GET = rota(async () => {
  const ctx = await contexto();
  return ok(await placar(ctx));
});
