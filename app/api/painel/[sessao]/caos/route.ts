import { contexto, ok, rota } from '@/lib/http';
import { CAOS_PADRAO, salvarCaos, type ConfigCaos } from '@/lib/caos';

export const PUT = rota(async (req: Request, { params }: { params: Promise<{ sessao: string }> }) => {
  const { sessao } = await params;
  const recebido = (await req.json()) as Partial<ConfigCaos>;
  // Só aceita as chaves conhecidas, como booleanos.
  const limpar = <T extends Record<string, boolean>>(base: T, v: Partial<T> | undefined) =>
    Object.fromEntries(Object.keys(base).map((k) => [k, Boolean(v?.[k as keyof T])])) as T;
  const config: ConfigCaos = {
    cenario: recebido.cenario === 'exemplo-guia' ? 'exemplo-guia' : 'catalogo-d2',
    banco: limpar(CAOS_PADRAO.banco, recebido.banco),
    rede: limpar(CAOS_PADRAO.rede, recebido.rede),
  };
  const ctx = await contexto();
  await salvarCaos(ctx.db, sessao.slice(0, 12), config);
  return ok(config);
});
