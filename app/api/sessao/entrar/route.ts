import type { Hex } from 'viem';
import { consumirDesafio, verificarAssinatura, type AssinaturaCliente } from '@/lib/autenticacao';
import { abrirSessao, contexto, ok, origemDa, rota } from '@/lib/http';
import { buscarUsuarioPorQualquerCredencial, chaveDaCredencial } from '@/lib/servicos/usuarios';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const corpo = (await req.json()) as { desafioId: string; assinatura: AssinaturaCliente };
  const ctx = await contexto();
  const credencial = corpo.assinatura?.credencialId;
  const usuario = credencial ? await buscarUsuarioPorQualquerCredencial(ctx.db, credencial) : null;
  if (!usuario) throw new ErroNegocio('Não encontramos uma conta para este acesso. Toque em "Experimentar agora".', 404, 'sem_conta');
  const d = await consumirDesafio(ctx.db, corpo.desafioId, 'entrada', null);
  if (!d) throw new ErroNegocio('O pedido de entrada expirou. Tente de novo.', 409);
  if (!(await verificarAssinatura(d.desafio as Hex, await chaveDaCredencial(ctx.db, usuario, credencial), corpo.assinatura, origemDa(req)))) {
    throw new ErroNegocio('Não conseguimos confirmar que foi você.', 401);
  }
  await abrirSessao(usuario.id);
  return ok({ usuario: { id: usuario.id, tipo: usuario.tipo_assinante } });
});
