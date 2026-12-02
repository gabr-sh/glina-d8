import { contexto, exigirUsuario, ok, rota } from '@/lib/http';
import { criarPedido } from '@/lib/servicos/pedidos';
import { formatarCambio, formatarDolares, formatarReais, formatarCotas } from '@/lib/dinheiro';

export const POST = rota(async (req: Request) => {
  const ctx = await contexto();
  const usuario = await exigirUsuario(ctx);
  const corpo = (await req.json()) as { valorCentavos: number; sessao?: string | null; inicioJornada?: string | null };
  const p = await criarPedido(ctx, {
    usuario,
    valorCentavos: Number(corpo.valorCentavos),
    sessao: corpo.sessao ? String(corpo.sessao).slice(0, 12) : null,
    inicioJornada: corpo.inicioJornada ?? null,
  });
  const v = p.previa;
  return ok({
    id: p.id,
    codigo: p.codigo,
    texto: p.texto,
    desafio: p.desafio,
    previa: {
      cotasMicro: v.cotasMicro,
      linhas: [
        { rotulo: 'Você paga', valor: formatarReais(v.valorCentavos) },
        { rotulo: 'Imposto (IOF)', valor: '− ' + formatarReais(v.iofCentavos) },
        { rotulo: `Convertido em dólar (R$ ${formatarCambio(v.parametros.cambioMilesimos)})`, valor: formatarDolares(v.dolaresCentavos) },
        { rotulo: 'Tarifa da operação', valor: '− ' + formatarDolares(v.taxaCentavosUsd) },
        { rotulo: 'Investido no fundo', valor: formatarDolares(v.investidoCentavosUsd) },
      ],
      cotas: formatarCotas(v.cotasMicro),
      valorCota: formatarDolares(v.parametros.valorCotaCentavosUsd),
      cenario: v.parametros.nome,
    },
  });
});
