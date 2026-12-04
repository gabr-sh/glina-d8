// Utilidades das rotas de API.

import { after, NextResponse } from 'next/server';
import { cookies, headers } from 'next/headers';
import { db } from './db';
import { ctxPadrao, ErroNegocio, type Ctx } from './servicos/contexto';
import { COOKIE_SESSAO, emitirSessao, lerSessaoCompleta } from './autenticacao';
import { buscarUsuario, type Usuario } from './servicos/usuarios';

export async function contexto(): Promise<Ctx> {
  const banco = await db();
  return ctxPadrao(banco, (fn) =>
    after(async () => {
      try {
        await fn();
      } catch (e) {
        console.error('[after]', e);
      }
    }),
  );
}

/**
 * Nome do cookie de sessão. No ensaio "Perdi o celular" do palco, dois celulares emulados dividem o
 * mesmo navegador; cada um avisa qual é (cabeçalho) e tem o próprio cookie. O cabeçalho só escolhe
 * entre cookies do próprio navegador: não dá acesso a nada de outra pessoa.
 */
export async function cookieDeSessao() {
  const a = (await headers()).get('x-glina-aparelho');
  return a === 'antigo' || a === 'novo' ? `${COOKIE_SESSAO}_${a}` : COOKIE_SESSAO;
}

export async function usuarioAtual(ctx: Ctx): Promise<Usuario | null> {
  const s = lerSessaoCompleta((await cookies()).get(await cookieDeSessao())?.value);
  const u = await buscarUsuario(ctx.db, s?.u ?? null);
  // Depois de uma recuperação de acesso, o aparelho perdido perde a sessão também.
  if (u?.sessoes_validas_desde && s && s.iat * 1000 < new Date(u.sessoes_validas_desde).getTime()) return null;
  return u;
}

export async function exigirUsuario(ctx: Ctx): Promise<Usuario> {
  const u = await usuarioAtual(ctx);
  if (!u) throw new ErroNegocio('Sua sessão terminou. Toque em "Entrar" para continuar.', 401, 'sem_sessao');
  return u;
}

export async function abrirSessao(usuarioId: string) {
  const s = emitirSessao(usuarioId);
  (await cookies()).set(await cookieDeSessao(), s.valor, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: s.maxAge,
  });
}

export function origemDa(req: Request) {
  const h = req.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/** Envolve o handler: erros de negócio viram JSON legível; o resto vira 500 genérico. */
export function rota<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof ErroNegocio) return NextResponse.json({ erro: e.message, codigo: e.codigo }, { status: e.status });
      console.error(e);
      return NextResponse.json({ erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.' }, { status: 500 });
    }
  };
}

export const ok = (dados: unknown, status = 200) => NextResponse.json(dados, { status });
