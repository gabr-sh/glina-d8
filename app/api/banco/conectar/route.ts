// "Conectar seu banco": o consentimento único do Pix por biometria (Jornada Sem Redirecionamento
// do Open Finance), simulado. Na vida real, a pessoa vai uma vez ao app do banco para autorizar;
// depois, cada Pix é confirmado só com a biometria, sem sair da Glina.
import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { conectarBanco } from '@/lib/servicos/usuarios';

export const POST = rota(async () => {
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  await conectarBanco(ctx.db, usuario.id);
  return ok({ conectado: true });
});
