'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export function Moldura({ children, cronometro, voltar }: { children: React.ReactNode; cronometro?: number | null; voltar?: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col px-5 pb-8 pt-4">
      <header className="mb-4 flex h-10 items-center justify-between">
        {voltar ? (
          <button onClick={voltar} className="foco -ml-2 rounded-lg px-2 py-1 text-[16px] text-tinta-suave" aria-label="Voltar">
            ← Voltar
          </button>
        ) : (
          <Link href="/app" className="font-display text-[20px] font-extrabold tracking-tight text-tinta">
            glina<span className="text-pessego-500">.</span>
          </Link>
        )}
        {cronometro != null && <Cronometro inicio={cronometro} />}
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mt-8 text-center text-[12px] leading-snug text-cacau-500">
        Demonstração do Hacklab Glina 2026 · valores e pagamentos fictícios
      </footer>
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
      className={`rounded-full px-3 py-1 font-mono text-[14px] tabular-nums ${s > 60 ? 'bg-alerta-claro text-alerta' : 'bg-creme-200 text-tinta'}`}
      aria-label={`Tempo desde o início: ${Math.floor(s)} segundos`}
    >
      ⏱ {s.toFixed(1).replace('.', ',')} s
    </span>
  );
}

export function Titulo({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-tight text-tinta">{children}</h1>
      {sub && <p className="mt-2 text-[17px] leading-snug text-tinta-suave">{sub}</p>}
    </div>
  );
}

export function Aviso({ tom = 'alerta', children }: { tom?: 'alerta' | 'erro' | 'sucesso'; children: React.ReactNode }) {
  const cores = {
    alerta: 'bg-alerta-claro text-alerta',
    erro: 'bg-erro-claro text-erro',
    sucesso: 'bg-sucesso-claro text-sucesso',
  }[tom];
  return (
    <div role={tom === 'erro' ? 'alert' : 'status'} className={`rounded-2xl px-4 py-3 text-[16px] leading-snug ${cores}`}>
      {children}
    </div>
  );
}

export function Linha({ rotulo, valor, forte }: { rotulo: React.ReactNode; valor: React.ReactNode; forte?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2 ${forte ? 'text-[18px] font-bold' : 'text-[16px]'}`}>
      <span className={forte ? 'text-tinta' : 'text-tinta-suave'}>{rotulo}</span>
      <span className="text-right tabular-nums text-tinta">{valor}</span>
    </div>
  );
}

export function Carregando({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-creme-50/40 border-t-creme-50" aria-hidden />
      {texto}
    </span>
  );
}

export function Passo({ estado, children }: { estado: 'feito' | 'agora' | 'depois'; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2 text-[17px]">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${
          estado === 'feito' ? 'bg-sucesso text-white' : estado === 'agora' ? 'bg-pessego-400 text-tinta pulso' : 'bg-creme-200 text-cacau-500'
        }`}
        aria-hidden
      >
        {estado === 'feito' ? '✓' : '•'}
      </span>
      <span className={estado === 'depois' ? 'text-cacau-500' : 'text-tinta'}>{children}</span>
    </li>
  );
}
