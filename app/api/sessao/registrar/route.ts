// Primeira visita: o acesso acabou de ser criado no aparelho. Guardamos só a chave pública.
// - passkey: Face ID / digital; a chave privada nunca sai do aparelho.
// - local: chave guardada no navegador (modo sem biometria, só demonstração).
// - local + e-mail: o mesmo modo, com um e-mail qualquer como nome da conta (teste dos jurados).
import { abrirSessao, contexto, ok, rota } from '@/lib/http';
import { registrarEvento } from '@/lib/estados';
import { EMAIL_DE_TESTE, registrarUsuario } from '@/lib/servicos/usuarios';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const corpo = (await req.json()) as { credencialId?: string; chavePublica?: string; tipo?: 'passkey' | 'local'; email?: string; sessao?: string };
  if (!corpo.credencialId || !corpo.chavePublica || !/^0x[0-9a-fA-F]+$/.test(corpo.chavePublica)) {
    throw new ErroNegocio('Dados de acesso incompletos.', 400);
  }
  const tipo = corpo.tipo === 'local' ? 'local' : 'passkey';
  const email = corpo.email?.trim().toLowerCase() || null;
  if (email && (!EMAIL_DE_TESTE.test(email) || tipo !== 'local')) {
    throw new ErroNegocio('Confira o e-mail: falta algo como nome@exemplo.com.', 400, 'email_invalido');
  }
  const sessao = corpo.sessao && /^[A-Za-z0-9]{3,16}$/.test(corpo.sessao) ? corpo.sessao : null;
  const ctx = await contexto();
  const u = await registrarUsuario(ctx.db, { credencialId: corpo.credencialId, chavePublica: corpo.chavePublica, tipo, email });
  // A página de auditoria acompanha a sessão: o acesso aparece no raio-x como um passo do servidor.
  if (sessao) await registrarEvento(ctx.db, { sessao, tipo: 'acesso_criado', detalhe: { tipo: email ? 'email' : tipo } });
  await abrirSessao(u.id);
  return ok({ usuario: { id: u.id, tipo: u.tipo_assinante } });
});
