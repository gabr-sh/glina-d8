// Status do pedido de recuperação. Também é o motor da execução: depois da espera, a consulta
// agenda a troca da chave (no contrato, qualquer pessoa pode executar).
import { contexto, ok, rota } from '@/lib/http';
import { avancarRecuperacao, situacaoRecuperacao } from '@/lib/servicos/recuperacao';

export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  const s = await situacaoRecuperacao(ctx, id);
  if (s.estado === 'EM_ESPERA' && (s.segundosRestantes ?? 1) <= 0) ctx.agendar(() => avancarRecuperacao(ctx, id));
  return ok(s);
});
