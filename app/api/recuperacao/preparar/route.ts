// "Perdi meu celular", passo 1: com o kit de emergência aberto neste aparelho e a chave nova criada,
// devolve os termos exatos que o kit assina e o desafio que a chave nova assina (prova de posse).
// Não exige sessão (a pessoa perdeu o acesso): quem abre o pedido é o kit.
import { contexto, ok, rota } from '@/lib/http';
import { prepararRecuperacao } from '@/lib/servicos/recuperacao';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const c = (await req.json()) as { chaveKit?: string; credencialId?: string; chavePublica?: string; tipo?: string };
  if (!c.chaveKit || !c.credencialId || !c.chavePublica) throw new ErroNegocio('Abra o seu kit e crie a chave nova.', 400);
  const ctx = await contexto();
  return ok(
    await prepararRecuperacao(ctx, {
      chaveKit: c.chaveKit.slice(0, 64),
      credencialId: c.credencialId.slice(0, 300),
      chavePublica: c.chavePublica.slice(0, 200),
      tipo: c.tipo === 'local' ? 'local' : 'passkey',
    }),
  );
});
