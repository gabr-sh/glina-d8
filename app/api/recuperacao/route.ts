// "Perdi meu celular": abre o pedido de recuperação com uma chave nova criada neste aparelho.
// Não exige sessão (a pessoa perdeu o acesso); quem decide são os guardiões, depois da espera.
import { contexto, ok, rota } from '@/lib/http';
import { iniciarRecuperacao } from '@/lib/servicos/recuperacao';
import { ErroNegocio } from '@/lib/servicos/contexto';

export const POST = rota(async (req: Request) => {
  const c = (await req.json()) as { identificador?: string; credencialId?: string; chavePublica?: string; tipo?: string; sessao?: string };
  if (!c.identificador || !c.credencialId || !c.chavePublica) throw new ErroNegocio('Informe a conta e crie a chave nova.', 400);
  const sessao = c.sessao && /^[A-Za-z0-9]{3,16}$/.test(c.sessao) ? c.sessao : null;
  const ctx = await contexto();
  const r = await iniciarRecuperacao(ctx, {
    identificador: c.identificador.slice(0, 120),
    credencialId: c.credencialId.slice(0, 300),
    chavePublica: c.chavePublica,
    tipo: c.tipo === 'local' ? 'local' : 'passkey',
    sessao,
    // O celular novo do ensaio do palco se identifica (lib/cliente/aparelho.ts): espera de teste.
    ensaio: req.headers.get('x-glina-aparelho') === 'novo',
  });
  return ok(r, 201);
});
