// Passo 1 de uma mudança na conta (outro aparelho, ativar a recuperação, cancelar um pedido):
// devolve o texto que a pessoa assina e, na rede real, as chamadas que a conta vai fazer.
import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { prepararMudanca, type Mudanca } from '@/lib/servicos/recuperacao';

export const POST = rota(async (req: Request) => {
  const { mudanca } = (await req.json()) as { mudanca: Mudanca };
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  return ok(await prepararMudanca(ctx, usuario, mudanca));
});
