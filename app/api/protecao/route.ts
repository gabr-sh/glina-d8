// Glina Recovery · o que a tela "Proteja suas cotas" mostra: chaves da conta, guardiões e algum
// pedido de recuperação em andamento (para a pessoa cancelar, se não foi ela).
import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { estadoProtecao } from '@/lib/servicos/recuperacao';

export const GET = rota(async () => {
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  return ok(await estadoProtecao(ctx, usuario));
});
