'use client';

// Peças comuns das telas do investidor, no padrão visual "Linha": fios finos, rótulos em caixa-alta,
// números grandes e blocos grafite. A lógica de cada tela fica em Jornada.tsx e MinhasCotas.tsx.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AvatarLina, type PoseLina } from '@/components/Lina';
import { LogoGlina } from '@/components/linha';

export function Moldura({
  children,
  cronometro,
  voltar,
  avatar,
  base,
}: {
  children: React.ReactNode;
  cronometro?: number | null;
  voltar?: () => void;
  /** Pose da Lina no canto superior esquerdo. Sem ela, aparece a logo da Glina. */
  avatar?: PoseLina;
  /** Bloco de largura total no pé da tela (ex.: o bloco grafite com o botão). */
  base?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
      <div className="flex flex-1 flex-col px-[22px] pb-6" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
        <header className="mb-5 flex min-h-[52px] items-center justify-between gap-3">
          {voltar ? (
            <button onClick={voltar} className="foco -ml-2 rounded-lg px-2 py-2 font-display text-[16px] font-medium text-tinta" aria-label="Voltar">
              ← Voltar
            </button>
          ) : avatar ? (
            <AvatarLina pose={avatar} />
          ) : (
            <Link href="/app/cotas" aria-label="Início" className="py-2">
              <LogoGlina altura={26} />
            </Link>
          )}
          {cronometro != null && <Cronometro inicio={cronometro} />}
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
      {/* Telas com bloco grafite fixo no pé (ex.: Valor) já fecham a página; nelas o rodapé ficaria
          colado em outra faixa escura, então não aparece. */}
      {base ?? <RodapeDemo />}
    </div>
  );
}

/**
 * Faixa grafite no fim da página, no mesmo tom do botão principal. Fecha a tela como um app
 * fecha e deixa o aviso de "dados fictícios" sempre no mesmo lugar, em todas as telas.
 */
export function RodapeDemo() {
  return (
    <footer
      className="bg-tinta px-[22px] pt-4 text-center text-[12px] leading-snug text-cacau-300"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      Demonstração do Hacklab Glina 2026 · valores e pagamentos fictícios
    </footer>
  );
}

/** Bloco grafite de largura total, no pé da tela. */
export function BaseEscura({ children, fixa }: { children: React.ReactNode; fixa?: boolean }) {
  return (
    <div
      className={`l-escuro flex flex-col gap-3 px-[22px] pt-4 ${fixa ? 'sticky bottom-0 z-10 shadow-[0_-8px_24px_rgba(36,31,27,0.18)]' : ''}`}
      style={{ paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}
    >
      {children}
    </div>
  );
}

export function Cronometro({ inicio, parado }: { inicio: number; parado?: number | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (parado) return;
    const t = setInterval(() => setAgora(Date.now()), 100);
    return () => clearInterval(t);
  }, [parado]);
  const s = ((parado ?? agora) - inicio) / 1000;
  return (
    <span
      data-testid="cronometro"
      className={`inline-flex items-center gap-2 border-[1.5px] px-3 py-1 font-numero text-[15px] font-medium tabular-nums ${
        s > 60 ? 'border-alerta text-alerta' : 'border-tinta text-tinta'
      }`}
      aria-label={`Tempo desde o início: ${Math.floor(s)} segundos`}
    >
      <span className={`h-2 w-2 rounded-full ${s > 60 ? 'bg-alerta' : 'bg-pessego-500'} ${parado ? '' : 'pulso'}`} aria-hidden />
      {s.toFixed(1).replace('.', ',')} s
    </span>
  );
}

/** Progresso da compra: Acesso · Valor · Pagamento. */
export function Etapas({ atual }: { atual: 1 | 2 | 3 }) {
  const nomes = ['Acesso', 'Valor', 'Pagamento'];
  return (
    <div className="mb-6" aria-label={`Passo ${atual} de 3: ${nomes[atual - 1]}`}>
      <div className="grid grid-cols-3 gap-1.5">
        {nomes.map((n, i) => (
          <div key={n}>
            <div className={`h-[3px] ${i < atual ? 'bg-tinta' : 'bg-cacau-300'}`} />
            <div className={`mt-1.5 l-rotulo text-[11.5px] ${i < atual ? 'text-tinta' : 'text-cacau-500'}`}>{n}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Titulo({ children, sub, rotulo }: { children: React.ReactNode; sub?: React.ReactNode; rotulo?: React.ReactNode }) {
  return (
    <div className="mb-6">
      {rotulo && <div className="l-rotulo mb-3 text-tinta-suave">{rotulo}</div>}
      <h1 className="l-titulo">{children}</h1>
      {sub && <p className="l-texto mt-3">{sub}</p>}
    </div>
  );
}

/** Aviso no padrão Linha: fio fino em cima, um quadradinho com "!" e o texto, sem caixa colorida. */
export function Aviso({ tom = 'alerta', children }: { tom?: 'alerta' | 'erro' | 'sucesso'; children: React.ReactNode }) {
  const cor = { alerta: 'border-alerta text-alerta', erro: 'border-erro text-erro', sucesso: 'border-sucesso text-sucesso' }[tom];
  return (
    <div role={tom === 'erro' ? 'alert' : 'status'} className={`flex items-start gap-3 border-t-[1.5px] pt-3 ${cor}`}>
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-[1.5px] border-current font-numero text-[14px] font-semibold" aria-hidden>
        {tom === 'sucesso' ? '✓' : '!'}
      </span>
      <span className="text-[16px] leading-snug text-tinta">{children}</span>
    </div>
  );
}

/** Linha de tabela: rótulo em caixa-alta à esquerda, valor à direita, separadas por fio. */
export function Linha({ rotulo, valor, forte }: { rotulo: React.ReactNode; valor: React.ReactNode; forte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-cacau-300 py-3 last:border-0">
      <span className={`l-rotulo text-[12.5px] ${forte ? 'text-tinta' : 'text-tinta-suave'}`}>{rotulo}</span>
      <span className={`text-right font-numero tabular-nums text-tinta ${forte ? 'text-[22px] font-medium' : 'text-[16.5px]'}`}>{valor}</span>
    </div>
  );
}

export function Carregando({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
      {texto}
    </span>
  );
}

export function Passo({ estado, children }: { estado: 'feito' | 'agora' | 'depois'; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-cacau-300 py-3 text-[17px] last:border-0">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center text-[14px] font-bold ${
          estado === 'feito'
            ? 'bg-tinta text-creme-100'
            : estado === 'agora'
              ? 'bg-pessego-500 text-creme-100 pulso'
              : 'border-[1.5px] border-cacau-300 text-cacau-500'
        }`}
        aria-hidden
      >
        {estado === 'feito' ? '✓' : ''}
      </span>
      <span className={estado === 'depois' ? 'text-cacau-500' : 'text-tinta'}>{children}</span>
    </li>
  );
}
