// Entrar de novo (ex.: iPhone novo com a mesma conta Apple): o servidor cria um desafio,
// a passkey sincronizada assina, e o servidor reconhece a pessoa pela credencial.
import { randomBytes } from 'node:crypto';
import { criarDesafio } from '@/lib/autenticacao';
import { contexto, ok, rota } from '@/lib/http';

export const POST = rota(async () => {
  const ctx = await contexto();
  const d = await criarDesafio(ctx.db, 'entrada', 'Entrar na Glina ' + randomBytes(8).toString('hex'), null, null, 120);
  return ok(d);
});
