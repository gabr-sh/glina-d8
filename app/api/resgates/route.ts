import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { iniciarResgate } from '@/lib/servicos/resgates';
import { formatarCotas, formatarReais } from '@/lib/dinheiro';

export const POST = rota(async (req: Request) => {
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const corpo = (await req.json()) as { cotasMicro: number; sessao?: string | null };
  const r = await iniciarResgate(ctx, { usuario, cotasMicro: Number(corpo.cotasMicro), sessao: corpo.sessao ?? null });
  return ok({ ...r, cotas: formatarCotas(r.cotasMicro), valorEstimado: formatarReais(r.valorEstimadoCentavos), tipoAcesso: usuario.tipo_assinante });
});
