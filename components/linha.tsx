// Peças visuais da identidade "Linha": logo da Glina, números com decimal em tom mais claro,
// hachuras (cada linha, uma cota) e a régua de segundos do recibo.

import type { CSSProperties } from 'react';

/** Logo da Glina redesenhada em vetor (mesmas formas do site oficial: o "g" com anel, ponto e arco). */
export function LogoGlina({ altura = 28, cor = '#A0805A', className = '' }: { altura?: number; cor?: string; className?: string }) {
  return (
    <svg viewBox="-3 -10 172 87" height={altura} width={(altura * 172) / 87} className={className} role="img" aria-label="glina">
      <g fill="none" stroke={cor} strokeWidth="4.6">
        <circle cx="22" cy="30" r="17.5" />
        <path d="M22 12.5H39.5" />
        <path d="M6.5 56a15.5 15.5 0 0 0 31 0" />
        <path d="M56 -6V47.5" />
        <path d="M72 12.5V47.5" />
        <path d="M88 12.5V47.5M88 30a15 15 0 0 1 30 0V47.5" />
        <circle cx="146" cy="30" r="17.5" />
        <path d="M163.5 12.5V47.5" />
      </g>
      <g fill={cor}>
        <circle cx="22" cy="30" r="3.8" />
        <circle cx="72" cy="1" r="3.4" />
      </g>
    </svg>
  );
}

/** Só o "g" da Glina, para selos e ícones. */
export function SimboloGlina({ altura = 24, cor = '#A0805A' }: { altura?: number; cor?: string }) {
  return (
    <svg viewBox="-1 9 46 68" height={altura} width={(altura * 46) / 68} role="img" aria-label="glina">
      <g fill="none" stroke={cor} strokeWidth="4.6">
        <circle cx="22" cy="30" r="17.5" />
        <path d="M22 12.5H39.5" />
        <path d="M6.5 56a15.5 15.5 0 0 0 31 0" />
      </g>
      <circle cx="22" cy="30" r="3.8" fill={cor} />
    </svg>
  );
}

/** "R$ 1.000,00" → R$ 1.000 + ,00 (decimal mais claro), como nos mockups. */
export function Numero({ texto, tamanho, className = '', style }: { texto: string; tamanho: number; className?: string; style?: CSSProperties }) {
  const i = texto.lastIndexOf(',');
  const inteiro = i >= 0 ? texto.slice(0, i) : texto;
  const decimal = i >= 0 ? texto.slice(i) : '';
  return (
    <span className={`l-numero ${className}`} style={{ fontSize: tamanho, ...style }}>
      {inteiro}
      {decimal && <span className="decimal">{decimal}</span>}
    </span>
  );
}

/** Linhas verticais finas (hachuras). */
export function Hachuras({
  alturas,
  cor = '#8A6E4C',
  cores,
  espessura = 1.5,
  alinhar = 'end',
  altura,
  animar = false,
  intervaloMs = 70,
  origem = 'bottom',
  className = '',
}: {
  alturas: number[];
  cor?: string;
  cores?: string[];
  espessura?: number;
  alinhar?: 'start' | 'end' | 'center';
  altura?: number;
  animar?: boolean;
  intervaloMs?: number;
  /** De onde a linha "cresce" na animação: de baixo (padrão) ou escorrendo de cima. */
  origem?: 'top' | 'bottom';
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`flex justify-between ${alinhar === 'start' ? 'items-start' : alinhar === 'center' ? 'items-center' : 'items-end'} ${className}`}
      style={{ height: altura ?? Math.max(...alturas, 0) }}
    >
      {alturas.map((h, i) => (
        <span
          key={i}
          className={animar ? 'hachura-surge' : undefined}
          style={{
            width: espessura,
            height: h,
            background: cores?.[i] ?? cor,
            animationDelay: animar ? `${i * intervaloMs}ms` : undefined,
            transformOrigin: origem,
          }}
        />
      ))}
    </div>
  );
}

const PACOTES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

/**
 * Escala do "mapa": até 25 linhas, cada linha é uma cota. Acima disso, cada linha vira um pacote
 * (1, 2, 5, 10, 20, 50…) e mostramos "= N cotas" embaixo da primeira linha.
 */
export function escalaCotas(cotas: number, maximo = 25) {
  const porLinha = PACOTES.find((p) => Math.ceil(cotas / p) <= maximo) ?? PACOTES[PACOTES.length - 1];
  const cheias = Math.floor(cotas / porLinha);
  const resto = cotas / porLinha - cheias;
  return { porLinha, cheias, resto };
}

/** Alturas das linhas para um número de cotas: cheias e, se houver fração, uma mais curta no fim. */
export function linhasDasCotas(cotas: number, altura: number) {
  const { cheias, resto } = escalaCotas(cotas);
  const alturas = Array.from({ length: cheias }, () => altura);
  if (resto > 0.005) alturas.push(Math.max(4, Math.round(altura * resto)));
  return alturas;
}

/**
 * Barras das cotas: uma linha por cota (ou por pacote), a última mais curta quando há fração.
 * `destacar` pinta as N primeiras cotas de outra cor (ex.: as que vão ser resgatadas).
 */
export function BarrasCotas({
  cotas,
  altura = 120,
  cor = '#F4F2ED',
  corDestaque,
  destacar = 0,
  espessura = 3,
  animar = false,
  legendaCor = '#ABA59A',
}: {
  cotas: number;
  altura?: number;
  cor?: string;
  corDestaque?: string;
  destacar?: number;
  espessura?: number;
  animar?: boolean;
  legendaCor?: string;
}) {
  const { porLinha } = escalaCotas(cotas);
  const alturas = linhasDasCotas(cotas, altura);
  const limite = destacar / porLinha;
  const cores = alturas.map((_, i) => (corDestaque && i < limite ? corDestaque : cor));
  return (
    <div>
      <div className="flex items-end gap-[clamp(4px,2.2vw,10px)]" style={{ height: altura }} aria-hidden>
        {alturas.map((h, i) => (
          <span
            key={i}
            className={animar ? 'hachura-surge' : undefined}
            style={{ width: espessura, height: h, background: cores[i], animationDelay: animar ? `${i * 90}ms` : undefined }}
          />
        ))}
      </div>
      {porLinha > 1 && (
        <div className="mt-1.5 text-[13px]" style={{ color: legendaCor }}>
          Cada linha = {porLinha.toLocaleString('pt-BR')} cotas
        </div>
      )}
    </div>
  );
}

/** Régua de 60 traços: cada traço é um segundo; os primeiros, escuros, mostram o tempo gasto. */
export function ReguaSegundos({ segundos }: { segundos: number }) {
  const passou = segundos > 60;
  const alturas = Array.from({ length: 60 }, (_, i) => (i % 10 === 0 ? 26 : 15));
  // Passou da meta: a régua inteira fica em coral, em vez de parecer que bateu os 60 s exatos.
  const cores = alturas.map((_, i) => (passou ? '#B8502F' : i < Math.round(segundos) ? '#241F1B' : '#CFC7B8'));
  return <Hachuras alturas={alturas} cores={cores} altura={26} />;
}

/** As três barras da marca, usadas no topo da abertura. */
export function TresBarras() {
  return (
    <div className="flex h-[30px] items-end gap-1" aria-hidden>
      <span className="h-[30px] w-1.5 bg-pessego-500" />
      <span className="h-[21px] w-1.5 bg-pessego-500" />
      <span className="h-3 w-1.5 bg-pessego-500" />
    </div>
  );
}
