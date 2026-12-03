import { cookies } from 'next/headers';
import { COOKIE_SESSAO } from '@/lib/autenticacao';
import { contexto, ok, rota, usuarioAtual } from '@/lib/http';

export const GET = rota(async () => {
  const ctx = await contexto();
  const u = await usuarioAtual(ctx);
  // A chave pública não é segredo: permite remontar a conta num aparelho novo.
  return ok({
    usuario: u
      ? { id: u.id, tipo: u.tipo_assinante, credencialId: u.credencial_id, chavePublica: u.chave_publica, bancoConectado: !!u.banco_conectado_em }
      : null,
  });
});

export const DELETE = rota(async () => {
  (await cookies()).delete(COOKIE_SESSAO);
  return ok({ saiu: true });
});
