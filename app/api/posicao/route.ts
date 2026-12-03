import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { posicao } from '@/lib/servicos/resgates';
import { pixPendente } from '@/lib/servicos/pedidos';
import { formatarCotas, formatarReais } from '@/lib/dinheiro';

export const GET = rota(async () => {
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const p = await posicao(ctx, usuario);
  const compras = await ctx.db.query<{ id: string; codigo: string; valor_centavos: number; cotas_micro: string; concluido_em: Date }>(
    `SELECT id, codigo, valor_centavos, cotas_micro::text, concluido_em FROM pedidos
     WHERE usuario_id = $1 AND estado = 'CONCLUIDO' ORDER BY concluido_em DESC LIMIT 10`,
    [usuario.id],
  );
  // Só resgates que a pessoa assinou. Um pedido iniciado e abandonado antes da assinatura
  // não é um resgate: nada saiu do nome dela, então não aparece nos comprovantes.
  const resgates = await ctx.db.query<{ id: string; codigo: string; estado: string; cotas_micro: string; valor_estimado_centavos: number; criado_em: Date }>(
    `SELECT id, codigo, estado, cotas_micro::text, valor_estimado_centavos, criado_em FROM resgates
     WHERE usuario_id = $1 AND estado <> 'AGUARDANDO_AUTORIZACAO' ORDER BY criado_em DESC LIMIT 10`,
    [usuario.id],
  );
  const pendente = await pixPendente(ctx, usuario);
  return ok({
    cotasMicro: p.cotasMicro,
    cotas: formatarCotas(p.cotasMicro),
    valorEstimado: formatarReais(p.valorEstimadoCentavos),
    valorEstimadoCentavos: p.valorEstimadoCentavos,
    // Para a tela calcular "≈ R$" de cada opção de resgate com a mesma conta do servidor.
    valorCotaCentavosUsd: p.valorCotaCentavosUsd,
    cambioMilesimos: p.parametros.cambioMilesimos,
    liberadoEm: p.liberadoEm,
    carenciaSegundos: p.carenciaSegundos,
    tipoAcesso: usuario.tipo_assinante,
    pixPendente: pendente
      ? { id: pendente.id, codigo: pendente.codigo, valor: formatarReais(pendente.valor_centavos), expiraEm: pendente.cobranca_expira_em }
      : null,
    compras: compras.map((c) => ({ id: c.id, codigo: c.codigo, valor: formatarReais(c.valor_centavos), cotas: formatarCotas(Number(c.cotas_micro)), em: c.concluido_em })),
    resgates: resgates.map((r) => ({ id: r.id, codigo: r.codigo, estado: r.estado, cotas: formatarCotas(Number(r.cotas_micro)), valor: formatarReais(r.valor_estimado_centavos), em: r.criado_em })),
  });
});
