'use client';

// Seletor BR | US, no mesmo desenho do site do Hacklab. Troca o idioma da página e dos celulares
// emulados (eles leem o mesmo valor). O próprio seletor não é traduzido (translate="no").

import { useSyncExternalStore } from 'react';
import { definirIdioma, useIdioma, type Idioma } from '@/lib/cliente/idioma';

const OPCOES: { id: Idioma; rotulo: string; nome: string }[] = [
  { id: 'pt', rotulo: 'BR', nome: 'Português' },
  { id: 'en', rotulo: 'US', nome: 'English' },
];

export function SeletorIdioma({ claro = false, className = '' }: { claro?: boolean; className?: string }) {
  const idioma = useIdioma();
  return (
    <div
      role="radiogroup"
      aria-label="Idioma · Language"
      translate="no"
      className={`inline-flex items-center gap-0.5 rounded-full p-[3px] ring-1 ${claro ? 'bg-creme-200 ring-tinta/10' : 'bg-white/[0.06] ring-white/15'} ${className}`}
      data-testid="seletor-idioma"
    >
      {OPCOES.map((o) => {
        const ativo = idioma === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={ativo}
            title={o.nome}
            onClick={() => definirIdioma(o.id)}
            className={`rounded-full px-2.5 py-1 text-[12px] font-semibold tracking-[0.04em] transition-colors ${
              ativo ? (claro ? 'bg-creme-50 text-tinta shadow-sm' : 'bg-creme-50 text-cacau-900') : claro ? 'text-tinta/60 hover:text-tinta' : 'text-cacau-300 hover:text-creme-50'
            }`}
            data-testid={`idioma-${o.id}`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Bandeira id={o.id} largura={16} />
              {o.rotulo}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const nada = () => () => {};
/** No app: só aparece aberto direto no navegador. Dentro do celular emulado, quem manda é a página. */
export function SeletorIdiomaAvulso(props: { claro?: boolean; className?: string }) {
  const sozinho = useSyncExternalStore(nada, () => window.top === window, () => false);
  return sozinho ? <SeletorIdioma {...props} /> : null;
}

/** Bandeiras simplificadas em SVG (emoji de bandeira não aparece no Windows). */
export function Bandeira({ id, largura = 22 }: { id: Idioma; largura?: number }) {
  const altura = Math.round(largura * 0.7);
  if (id === 'pt') {
    return (
      <svg width={largura} height={altura} viewBox="0 0 20 14" aria-hidden className="shrink-0 rounded-[2px]">
        <rect width="20" height="14" fill="#229E45" />
        <path d="M10 1.6 18.2 7 10 12.4 1.8 7Z" fill="#F8E509" />
        <circle cx="10" cy="7" r="3.3" fill="#2B49A3" />
        <path d="M6.9 6.3q3.2-.9 6.2.9" stroke="#fff" strokeWidth=".6" fill="none" />
      </svg>
    );
  }
  return (
    <svg width={largura} height={altura} viewBox="0 0 19 13.3" aria-hidden className="shrink-0 rounded-[2px]">
      <rect width="19" height="13.3" fill="#B22234" />
      {[1, 3, 5, 7, 9, 11].map((i) => (
        <rect key={i} y={i * 1.023} width="19" height="1.023" fill="#fff" />
      ))}
      <rect width="7.6" height="7.16" fill="#3C3B6E" />
      {[0, 1, 2, 3].map((l) =>
        [0, 1, 2, 3, 4].map((c) => <circle key={`${l}${c}`} cx={0.9 + c * 1.45 + (l % 2) * 0.7} cy={0.95 + l * 1.75} r=".35" fill="#fff" />),
      )}
    </svg>
  );
}

/** Versão grande, para a primeira dobra da página: bandeira e nome do idioma, impossível de não ver. */
export function SeletorIdiomaDestaque({ className = '' }: { className?: string }) {
  const idioma = useIdioma();
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`} translate="no">
      <span className="flex items-center gap-2 text-[13px] font-medium tracking-[0.06em] text-cacau-300 uppercase">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19M12 2.5c2.8 3 2.8 16 0 19M12 2.5c-2.8 3-2.8 16 0 19" />
        </svg>
        Idioma · Language
      </span>
      <div role="radiogroup" aria-label="Idioma · Language" className="inline-flex gap-1.5 rounded-full bg-white/[0.06] p-1 ring-1 ring-white/15" data-testid="seletor-idioma">
        {OPCOES.map((o) => {
          const ativo = idioma === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => definirIdioma(o.id)}
              className={`inline-flex min-h-[40px] items-center gap-2.5 rounded-full px-4 text-[15px] font-semibold transition-colors ${
                ativo ? 'bg-creme-50 text-cacau-900 shadow-sm' : 'text-creme-100 hover:bg-white/10'
              }`}
              data-testid={`idioma-${o.id}`}
            >
              <Bandeira id={o.id} largura={24} />
              {o.nome}
            </button>
          );
        })}
      </div>
    </div>
  );
}
