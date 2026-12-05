// "Perdi meu celular", passo 2: abre o pedido de recuperação. Não exige sessão (a pessoa perdeu o
// acesso), mas exige as duas provas: a assinatura do kit de emergência sobre os termos exatos e a da
// chave nova sobre o desafio do servidor. Sem o kit, não há pedido.
import type { Hex } from 'viem';
import { contexto, ok, origemDa, rota } from '@/lib/http';
import { iniciarRecuperacao } from '@/lib/servicos/recuperacao';
import { ErroNegocio } from '@/lib/servicos/contexto';
import type { AssinaturaCliente } from '@/lib/autenticacao';

export const POST = rota(async (req: Request) => {
  const c = (await req.json()) as {
    chaveKit?: string;
    credencialId?: string;
    chavePublica?: string;
    tipo?: string;
    desafioId?: string;
    provaPosse?: AssinaturaCliente;
    assinaturaKit?: string;
    sessao?: string;
  };
  if (!c.chaveKit || !c.credencialId || !c.chavePublica) throw new ErroNegocio('Abra o seu kit e crie a chave nova.', 400);
  if (!c.desafioId || !c.provaPosse || typeof c.assinaturaKit !== 'string' || !/^0x[0-9a-fA-F]+$/.test(c.assinaturaKit)) {
    throw new ErroNegocio('Falta a confirmação do kit de emergência.', 400, 'sem_kit');
  }
  const sessao = c.sessao && /^[A-Za-z0-9]{3,16}$/.test(c.sessao) ? c.sessao : null;
  const ctx = await contexto();
  const r = await iniciarRecuperacao(ctx, {
    chaveKit: c.chaveKit.slice(0, 64),
    credencialId: c.credencialId.slice(0, 300),
    chavePublica: c.chavePublica.slice(0, 200),
    tipo: c.tipo === 'local' ? 'local' : 'passkey',
    desafioId: c.desafioId.slice(0, 80),
    provaPosse: c.provaPosse,
    assinaturaKit: c.assinaturaKit as Hex,
    sessao,
    origem: origemDa(req),
    // O celular novo do ensaio do palco se identifica (lib/cliente/aparelho.ts): espera de teste.
    ensaio: req.headers.get('x-glina-aparelho') === 'novo',
  });
  return ok(r, 201);
});
