// Primeira visita: a passkey acabou de ser criada no aparelho. Guardamos só a chave pública.
import { abrirSessao, contexto, ok, rota } from '@/lib/http';
import { registrarUsuario } from '@/lib/servicos/usuarios';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const corpo = (await req.json()) as { credencialId?: string; chavePublica?: string; tipo?: 'passkey' | 'local' };
  if (!corpo.credencialId || !corpo.chavePublica || !/^0x[0-9a-fA-F]+$/.test(corpo.chavePublica)) {
    throw new ErroNegocio('Dados de acesso incompletos.', 400);
  }
  const tipo = corpo.tipo === 'local' ? 'local' : 'passkey';
  const ctx = await contexto();
  const u = await registrarUsuario(ctx.db, { credencialId: corpo.credencialId, chavePublica: corpo.chavePublica, tipo });
  await abrirSessao(u.id);
  return ok({ usuario: { id: u.id, tipo: u.tipo_assinante } });
});
