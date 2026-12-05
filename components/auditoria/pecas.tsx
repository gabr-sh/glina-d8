'use client';

import { useEffect, useRef, useState } from 'react';
import { COR, NO, type Marco, type Passo } from './arquitetura';
import { virgula } from './useAoVivo';

export function CabecalhoSecao({ numero, rotulo, titulo, children }: { numero: string; rotulo: string; titulo: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-5 max-w-[900px]">
      <p className="l-editorial flex items-center gap-3 text-pessego-400">
        <span className="font-numero text-[13px] text-cacau-500">{numero}</span>
        {rotulo}
      </p>
      <h2 className="mt-1.5 font-display text-[26px] font-medium leading-[1.1] tracking-[-0.025em] text-creme-50 sm:text-[32px]">{titulo}</h2>
      {children && <div className="mt-2 text-[15px] leading-relaxed text-cacau-300">{children}</div>}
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

// Tela lógica de um iPhone 14/15: o app sempre recebe 390 px de largura, como no aparelho.
const TELA_L = 390;
const TELA_A = 844;
const BARRA_STATUS = 47;
const BORDA = 13;

/**
 * iPhone em escala: o conteúdo é desenhado em 390 × 844 (tamanho real do aparelho) e a moldura
 * inteira é reduzida para caber em `largura` × `alturaMax`. Assim o app nunca fica espremido nem
 * cortado, em qualquer monitor ou zoom do sistema.
 */
export function IphoneEscalado({ children, largura, alturaMax }: { children: React.ReactNode; largura: number; alturaMax: number }) {
  const total = { l: TELA_L + 2 * BORDA, a: TELA_A + 2 * BORDA };
  const escala = Math.max(0.3, Math.min(largura / total.l, alturaMax / total.a, 1.15));
  return (
    <div className="relative shrink-0" style={{ width: total.l * escala, height: total.a * escala }}>
      <div
        className="absolute left-0 top-0 origin-top-left rounded-[58px] bg-[#0d0c0a] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7),0_0_0_1.5px_rgba(244,242,237,0.14)]"
        style={{ width: total.l, height: total.a, padding: BORDA, transform: `scale(${escala})` }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-[46px] bg-creme-100">
          {/* Barra de status do iPhone, fora da área do app (o app começa abaixo dela, como no Safari) */}
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-creme-100 px-8 text-[16px] font-semibold text-tinta" style={{ height: BARRA_STATUS }}>
            <span className="w-[60px]">9:41</span>
            <span className="h-[30px] w-[118px] rounded-full bg-[#0d0c0a]" />
            <span className="flex w-[60px] items-center justify-end gap-1.5" aria-hidden>
              <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
                <rect x="0" y="8" width="3" height="4" rx="1" />
                <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
                <rect x="10" y="3" width="3" height="9" rx="1" />
                <rect x="15" y="0" width="3" height="12" rx="1" />
              </svg>
              <svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="currentColor">
                <rect x="0.5" y="0.5" width="22" height="11" rx="3" strokeOpacity="0.4" />
                <rect x="2.5" y="2.5" width="18" height="7" rx="1.5" fill="currentColor" stroke="none" />
              </svg>
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0" style={{ top: BARRA_STATUS }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Mede o espaço de um elemento (largura) e da janela (altura), para dimensionar o iPhone. */
export function useEspacoDisponivel<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [espaco, setEspaco] = useState({ largura: 380, alturaJanela: 900 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setEspaco({ largura: el.clientWidth, alturaJanela: window.innerHeight });
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    window.addEventListener('resize', medir);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, []);
  return [ref, espaco] as const;
}

/** Registro passo a passo, mais novo embaixo, com rolagem automática. */
export function Registro({ passos, vazio = 'Nada ainda. Comece a jornada no celular.', alto = 360 }: { passos: Passo[]; vazio?: string; alto?: number }) {
  // O mais recente no topo: rolar para baixo é voltar no tempo. Sem rolagem automática, para não
  // tirar do lugar quem está lendo um passo antigo enquanto a compra avança.
  const recentes = [...passos].reverse();
  return (
    <ol className="rolagem-creme space-y-1.5 overflow-auto pr-1 font-mono text-[12px]" style={{ maxHeight: alto }} aria-live="polite" data-testid="registro-passos">
      {passos.length === 0 && <li className="font-sans text-[14px] text-cacau-500">{vazio}</li>}
      {recentes.map((p, i) => (
        <li key={p.id} className={`entrada-registro border-l-2 bg-black/20 px-3 py-1.5 ${i === 0 ? 'bg-white/[0.06]' : ''}`} style={{ borderColor: COR[p.tom] }}>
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

export function Cronometro({ segundos, concluido, parada, tamanho = 'g' }: { segundos: number | null; concluido?: boolean; parada?: string | null; tamanho?: 'g' | 'p' }) {
  const dentro = segundos == null || segundos <= 60;
  const pct = segundos == null ? 0 : Math.min(100, (segundos / 60) * 100);
  return (
    <div className={`border px-4 py-2 ${dentro ? 'border-[#A9C6A1]/35' : 'border-[#D9B07A]/40'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[11px] uppercase tracking-[0.14em] text-cacau-500">do Pix à cota</span>
        <span className={`font-numero font-medium tabular-nums ${tamanho === 'g' ? 'text-[30px]' : 'text-[22px]'} ${dentro ? 'text-[#A9C6A1]' : 'text-[#D9B07A]'}`}>
          {segundos == null ? '—' : `${virgula(segundos)} s`}
          {/* ✓ só quando ficou dentro da meta de 60 s; acima dela o número em âmbar já diz o resultado. */}
          {concluido && dentro ? ' ✓' : parada ? ' ■' : ''}
        </span>
      </div>
      <div className="mt-1 h-[3px] bg-white/10">
        <div className={`h-full transition-[width] duration-300 ${dentro ? 'bg-[#A9C6A1]' : 'bg-[#D9B07A]'}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-cacau-500">
        <span>0 s</span>
        <span>meta 60 s</span>
      </div>
      {parada && (
        <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[11.5px] leading-snug text-[#D9B07A]" role="status" data-testid="cronometro-parado">
          <b className="font-semibold">Cronômetro parado.</b> {parada}
        </p>
      )}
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

/**
 * Registro ampliado: o mesmo registro, numa janela larga por cima da página. Cada passo ocupa uma
 * linha com hora, onde aconteceu, título e detalhe lado a lado, sem a coluna apertada do painel.
 * Continua ao vivo enquanto está aberto. Esc ou o botão fecham.
 */
export function RegistroAmpliado({ passos, aberto, aoFechar }: { passos: Passo[]; aberto: boolean; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [antigosPrimeiro, setAntigosPrimeiro] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  const lista = antigosPrimeiro ? passos : [...passos].reverse();
  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      onClick={(e) => e.target === e.currentTarget && aoFechar()}
      aria-label="Registro passo a passo"
      className="m-auto w-[min(1200px,94vw)] bg-transparent p-0 text-creme-100 backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
      data-testid="registro-ampliado"
    >
      <div className="flex h-[86vh] flex-col p-5 ring-1 ring-white/15" style={{ background: '#24211d' }}>
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 pb-3">
          <span className="text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">Registro passo a passo</span>
          <span className="font-numero text-[12.5px] text-cacau-500">{passos.length} passos</span>
          <button
            type="button"
            onClick={() => setAntigosPrimeiro((v) => !v)}
            className="ml-auto px-3 py-1.5 text-[13px] text-cacau-300 ring-1 ring-white/15 hover:text-creme-50"
          >
            {antigosPrimeiro ? '↑ Mais recentes primeiro' : '↓ Em ordem, do primeiro ao último'}
          </button>
          <button type="button" onClick={aoFechar} className="px-3 py-1.5 text-[13px] text-creme-100 ring-1 ring-white/25 hover:bg-white/10" data-testid="fechar-registro-ampliado">
            ✕ Fechar
          </button>
        </div>
        <ol className="rolagem-creme mt-3 flex-1 space-y-1 overflow-y-auto pr-2" aria-live="polite">
          {passos.length === 0 && <li className="text-[14px] text-cacau-500">Nada ainda. Comece a jornada no celular.</li>}
          {lista.map((p, i) => (
            <li
              key={p.id}
              className={`grid grid-cols-[76px_170px_minmax(0,1fr)] items-baseline gap-x-4 border-l-2 bg-black/20 px-4 py-2.5 md:grid-cols-[76px_170px_minmax(220px,320px)_minmax(0,1fr)] ${
                i === 0 && !antigosPrimeiro ? 'bg-white/[0.06]' : ''
              }`}
              style={{ borderColor: COR[p.tom] }}
            >
              <span className="font-mono text-[12px] text-cacau-500">{p.em ? new Date(p.em).toLocaleTimeString('pt-BR') : '—'}</span>
              <span className="text-[12.5px] leading-snug text-cacau-300">
                {p.de ? `${NO[p.de].titulo} → ` : ''}
                {NO[p.no].titulo}
              </span>
              <span className="text-[14px] font-semibold leading-snug" style={{ color: COR[p.tom] }}>
                {p.tom === 'cadeia' ? '⛓ ' : p.tom === 'erro' ? '✗ ' : p.tom === 'alerta' ? '! ' : p.tom === 'ok' ? '✓ ' : '· '}
                {p.titulo}
              </span>
              <span className="col-span-3 mt-1 break-words font-mono text-[12.5px] leading-relaxed text-cacau-300 md:col-span-1 md:mt-0">
                {p.detalhe}
                {p.link && (
                  <a href={p.link} target="_blank" rel="noreferrer" className="ml-2 inline-block font-sans text-[#8FB8D9] underline">
                    conferir no explorador público ↗
                  </a>
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </dialog>
  );
}
