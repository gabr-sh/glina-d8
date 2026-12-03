'use client';

import { useEffect, useRef } from 'react';
import { COR, NO, type Marco, type Passo } from './arquitetura';
import { virgula } from './useAoVivo';

export function CabecalhoSecao({ numero, rotulo, titulo, children }: { numero: string; rotulo: string; titulo: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 max-w-[820px]">
      <p className="l-editorial flex items-center gap-3 text-pessego-400">
        <span className="font-numero text-[13px] text-cacau-500">{numero}</span>
        {rotulo}
      </p>
      <h2 className="mt-2 font-display text-[32px] font-medium leading-[1.08] tracking-[-0.025em] text-creme-50 sm:text-[38px]">{titulo}</h2>
      {children && <div className="mt-3 text-[16px] leading-relaxed text-cacau-300">{children}</div>}
    </header>
  );
}

/** Moldura de celular. O conteúdo (iframe do app ou tela simulada) preenche a área da tela. */
export function Celular({ children, largura = 340, className = '' }: { children: React.ReactNode; largura?: number | string; className?: string }) {
  return (
    <div className={`relative shrink-0 rounded-[46px] bg-[#0d0c0a] p-[11px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7),0_0_0_1px_rgba(244,242,237,0.12)] ${className}`} style={{ width: largura }}>
      <div className="relative overflow-hidden rounded-[36px] bg-creme-100" style={{ aspectRatio: '9 / 19.2' }}>
        <div className="pointer-events-none absolute left-1/2 top-[9px] z-10 h-[24px] w-[96px] -translate-x-1/2 rounded-full bg-[#0d0c0a]" />
        {children}
      </div>
    </div>
  );
}

/** Registro passo a passo, mais novo embaixo, com rolagem automática. */
export function Registro({ passos, vazio = 'Nada ainda. Comece a jornada no celular.', alto = 360 }: { passos: Passo[]; vazio?: string; alto?: number }) {
  const caixa = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const c = caixa.current;
    if (c) c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' });
  }, [passos.length]);
  return (
    <ol ref={caixa} className="space-y-1.5 overflow-auto pr-1 font-mono text-[12px]" style={{ maxHeight: alto }} aria-live="polite">
      {passos.length === 0 && <li className="font-sans text-[14px] text-cacau-500">{vazio}</li>}
      {passos.map((p, i) => (
        <li key={p.id} className={`entrada-registro border-l-2 bg-black/20 px-3 py-1.5 ${i === passos.length - 1 ? 'bg-white/[0.06]' : ''}`} style={{ borderColor: COR[p.tom] }}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-sans text-[13px] font-semibold" style={{ color: COR[p.tom] }}>
              {p.tom === 'cadeia' ? '⛓ ' : p.tom === 'erro' ? '✗ ' : p.tom === 'alerta' ? '! ' : p.tom === 'ok' ? '✓ ' : '· '}
              {p.titulo}
            </span>
            <span className="shrink-0 text-[10.5px] text-cacau-500">{p.em ? new Date(p.em).toLocaleTimeString('pt-BR') : NO[p.no].titulo}</span>
          </div>
          {p.detalhe && <div className="mt-0.5 break-words text-cacau-300">{p.detalhe}</div>}
          {p.link && (
            <a href={p.link} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-[#8FB8D9] underline">
              conferir no explorador público ↗
            </a>
          )}
        </li>
      ))}
    </ol>
  );
}

export function Marcos({ marcos, compacto = false }: { marcos: Marco[]; compacto?: boolean }) {
  return (
    <ol className={compacto ? 'space-y-1' : 'space-y-1.5'}>
      {marcos.map((m, i) => (
        <li
          key={m.id}
          className={`flex items-start gap-3 px-3 py-2 transition-colors ${m.erro ? 'bg-[#C9704F]/10 ring-1 ring-[#C9704F]/30' : m.agora ? 'bg-pessego-400/15 ring-1 ring-pessego-400/40' : ''}`}
        >
          <span
            className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center text-[11px] font-bold ${m.feito ? 'bg-[#7FA37A] text-cacau-950' : m.erro ? 'bg-[#C9704F] text-cacau-950' : 'ring-1 ring-white/25 text-cacau-500'}`}
          >
            {m.feito ? '✓' : m.erro ? '!' : i + 1}
          </span>
          <span>
            <span className={`block text-[14px] ${m.feito ? 'text-[#A9C6A1]' : m.agora ? 'text-pessego-300' : 'text-creme-100'}`}>{m.titulo}</span>
            {!compacto && <span className="block text-[12px] text-cacau-500">{m.sub}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Cronometro({ segundos, concluido, tamanho = 'g' }: { segundos: number | null; concluido?: boolean; tamanho?: 'g' | 'p' }) {
  const dentro = segundos == null || segundos <= 60;
  const pct = segundos == null ? 0 : Math.min(100, (segundos / 60) * 100);
  return (
    <div className={`border px-4 py-2 ${dentro ? 'border-[#A9C6A1]/35' : 'border-[#D9B07A]/40'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[11px] uppercase tracking-[0.14em] text-cacau-500">do Pix à cota</span>
        <span className={`font-numero font-medium tabular-nums ${tamanho === 'g' ? 'text-[30px]' : 'text-[22px]'} ${dentro ? 'text-[#A9C6A1]' : 'text-[#D9B07A]'}`}>
          {segundos == null ? '—' : `${virgula(segundos)} s`}
          {concluido ? ' ✓' : ''}
        </span>
      </div>
      <div className="mt-1 h-[3px] bg-white/10">
        <div className={`h-full transition-[width] duration-300 ${dentro ? 'bg-[#A9C6A1]' : 'bg-[#D9B07A]'}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-cacau-500">
        <span>0 s</span>
        <span>meta 60 s</span>
      </div>
    </div>
  );
}

export function BotaoControle({ children, onClick, href, ativo, titulo }: { children: React.ReactNode; onClick?: () => void; href?: string; ativo?: boolean; titulo?: string }) {
  const cls = `flex items-center gap-2 px-3 py-2 text-left text-[13.5px] ring-1 transition-colors ${ativo ? 'bg-pessego-500 text-creme-50 ring-pessego-500' : 'text-creme-100 ring-white/15 hover:bg-white/5'}`;
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls} title={titulo}>
        {children}
      </a>
    );
  return (
    <button type="button" onClick={onClick} className={cls} title={titulo}>
      {children}
    </button>
  );
}
