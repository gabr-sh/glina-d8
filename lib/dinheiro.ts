// Cálculo da prévia de custos, sempre em inteiros (centavos e micro-cotas), sem ponto flutuante
// no valor final. Os parâmetros são fictícios e configuráveis.

export type Parametros = {
  nome: string;
  /** Reais por dólar, em milésimos (5,100 → 5100). */
  cambioMilesimos: number;
  /** IOF em pontos-base (1% → 100). */
  iofBps: number;
  /** Taxa fixa em centavos de dólar (US$ 10 → 1000). */
  taxaCentavosUsd: number;
  /** Valor da cota em centavos de dólar (US$ 10 → 1000). */
  valorCotaCentavosUsd: number;
  /** Menor compra aceita, em centavos. Com a tarifa fixa, abaixo disso os custos passam de ~11%. */
  minimoCentavos?: number;
};

/** Parâmetros do catálogo fictício D-2 do Hacklab (câmbio R$ 5,10, IOF 1%, taxa US$ 10, cota US$ 10). */
export const PARAMETROS_CATALOGO: Parametros = {
  nome: 'catalogo-d2',
  cambioMilesimos: 5100,
  iofBps: 100,
  taxaCentavosUsd: 1000,
  valorCotaCentavosUsd: 1000,
  minimoCentavos: 50_000, // R$ 500: custos de 11,2%; com R$ 100 seriam 52%
};

/** Reproduz à risca o exemplo do guia oficial: DEMO-PAG-001, R$ 100 → 10 cotas. */
export const PARAMETROS_EXEMPLO_GUIA: Parametros = {
  nome: 'exemplo-guia',
  cambioMilesimos: 1000,
  iofBps: 0,
  taxaCentavosUsd: 0,
  valorCotaCentavosUsd: 1000,
  minimoCentavos: 10_000, // sem custos, o exemplo do guia vale a partir de R$ 100
};

export const CENARIOS: Record<string, Parametros> = {
  [PARAMETROS_CATALOGO.nome]: PARAMETROS_CATALOGO,
  [PARAMETROS_EXEMPLO_GUIA.nome]: PARAMETROS_EXEMPLO_GUIA,
};

export const VALOR_MINIMO_CENTAVOS = 50_000; // R$ 500 (catálogo)
export const VALOR_MAXIMO_CENTAVOS = 5_000_000; // R$ 50.000 (limite da demo)
export const MICRO = 1_000_000; // 1 cota = 1.000.000 micro-cotas (6 casas, igual ao contrato)
/** Menor fração mostrada na tela: 0,01 cota. */
export const CENTESIMO_DE_COTA = 10_000;

export const minimoDe = (p: Parametros) => p.minimoCentavos ?? VALOR_MINIMO_CENTAVOS;

export type Previa = {
  valorCentavos: number;
  iofCentavos: number;
  liquidoCentavos: number;
  dolaresCentavos: number;
  taxaCentavosUsd: number;
  /** Tarifa convertida em reais, para a conta da tela fechar numa moeda só. */
  taxaCentavos: number;
  /** O que vai para o fundo, em reais: pago − IOF − tarifa (a conta que a pessoa faz de cabeça). */
  fundoCentavos: number;
  investidoCentavosUsd: number;
  cotasMicro: number;
  parametros: Parametros;
};

export function calcularPrevia(valorCentavos: number, p: Parametros = PARAMETROS_CATALOGO): Previa {
  const minimo = minimoDe(p);
  if (!Number.isInteger(valorCentavos) || valorCentavos < minimo) {
    throw new ErroValor(`O valor mínimo é ${formatarReais(minimo)}.`);
  }
  if (valorCentavos > VALOR_MAXIMO_CENTAVOS) {
    throw new ErroValor(`O valor máximo nesta demonstração é ${formatarReais(VALOR_MAXIMO_CENTAVOS)}.`);
  }
  const iofCentavos = Math.round((valorCentavos * p.iofBps) / 10_000);
  const liquidoCentavos = valorCentavos - iofCentavos;
  const dolaresCentavos = Math.floor((liquidoCentavos * 1000) / p.cambioMilesimos);
  const investidoCentavosUsd = dolaresCentavos - p.taxaCentavosUsd;
  if (investidoCentavosUsd <= 0) throw new ErroValor('O valor não cobre a taxa da operação.');
  const cotasMicro = Math.floor((investidoCentavosUsd * MICRO) / p.valorCotaCentavosUsd);
  const taxaCentavos = Math.round((p.taxaCentavosUsd * p.cambioMilesimos) / 1000);
  return {
    valorCentavos,
    iofCentavos,
    liquidoCentavos,
    dolaresCentavos,
    taxaCentavosUsd: p.taxaCentavosUsd,
    taxaCentavos,
    fundoCentavos: valorCentavos - iofCentavos - taxaCentavos,
    investidoCentavosUsd,
    cotasMicro,
    parametros: p,
  };
}

/** Valor estimado de resgate em reais (sem IOF de saída na demo). */
export function valorResgateCentavos(cotasMicro: number, valorCotaCentavosUsd: number, p: Parametros = PARAMETROS_CATALOGO) {
  const usdCentavos = Math.floor((cotasMicro * valorCotaCentavosUsd) / MICRO);
  return Math.floor((usdCentavos * p.cambioMilesimos) / 1000);
}

export class ErroValor extends Error {}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' });

export const formatarReais = (centavos: number) => brl.format(centavos / 100);
export const formatarDolares = (centavos: number) => usd.format(centavos / 100);
/**
 * Cotas com N casas, sempre truncadas (nunca arredondadas para cima): a tela nunca mostra mais
 * cotas do que existem, e as somas batem (comprou 18,41; resgatou 9,20; sobram 9,21).
 */
export const formatarCotas = (micro: number, casas = 2) => {
  const passo = 10 ** Math.max(0, 6 - casas);
  const truncado = Math.trunc(micro / passo) * passo;
  return (truncado / MICRO).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
};

/** Arredonda micro-cotas para a fração mostrada na tela (0,01 cota), para baixo ou para cima. */
export const paraCentesimo = (micro: number, direcao: 'baixo' | 'cima' = 'baixo') =>
  (direcao === 'baixo' ? Math.floor(micro / CENTESIMO_DE_COTA) : Math.ceil(micro / CENTESIMO_DE_COTA)) * CENTESIMO_DE_COTA;

/** "30 dias", "2 minutos": a duração em palavras, para textos que a pessoa lê e assina. */
export function textoDuracao(segundos: number) {
  if (segundos <= 0) return 'imediato';
  if (segundos < 120) return `${segundos} segundos`;
  if (segundos < 7200) return `${Math.round(segundos / 60)} minutos`;
  if (segundos < 172_800) return `${Math.round(segundos / 3600)} horas`;
  return `${Math.round(segundos / 86_400)} dias`;
}
export const formatarCambio = (milesimos: number) =>
  (milesimos / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** "R$ 1.000,50" | "1000,50" | "1000" → centavos. */
export function reaisParaCentavos(texto: string): number {
  const limpo = texto.replace(/[^\d,]/g, '');
  const [inteiro, frac = ''] = limpo.split(',');
  return Number(inteiro || '0') * 100 + Number((frac + '00').slice(0, 2));
}
