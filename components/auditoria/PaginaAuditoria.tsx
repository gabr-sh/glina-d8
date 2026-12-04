'use client';

// Página de auditoria para a banca: tudo o que é preciso para avaliar, mastigado, numa página só.
// 01 teste real (QR) · 02 celular emulado + raio-x ao vivo · 03 tente quebrar · 04 pessoas
// · 05 pedido × entregue + placar. Uma única sessão de demonstração liga as seções.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LogoGlina } from '@/components/linha';
import { SecaoEmulador } from './SecaoEmulador';
import { SecaoEntrega } from './SecaoEntrega';
import { SecaoPessoas, TEM_ESTUDO } from './SecaoPessoas';
import { SecaoComoUsar } from './SecaoComoUsar';
import { SecaoTeste } from './SecaoTeste';
import { useAoVivo } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';

/**
 * Barra de rolagem nas cores do palco. Fica aqui, num <style> que só existe nesta página, e não no
 * globals.css: de lá, as regras ::-webkit-scrollbar não chegavam ao CSS servido (testado no Chrome)
 * e a barra continuava a do sistema. Continua sendo a barra nativa (arrasta, clica, teclado, leitor de
 * tela); muda só a cor. Chrome/Edge/Safari usam os pseudo-elementos, com hover no polegar; o
 * Firefox usa scrollbar-color, dentro do @supports porque no Chrome 121+ essa propriedade ganha dos
 * pseudo-elementos e apagaria o hover.
 */
const BARRA_DE_ROLAGEM = `
html::-webkit-scrollbar { width: 12px; }
html::-webkit-scrollbar-track { background: #26231f; border-left: 1px solid rgba(255, 255, 255, 0.06); }
html::-webkit-scrollbar-thumb { background: #8a6e4c; border-radius: 6px; border: 3px solid #26231f; }
html::-webkit-scrollbar-thumb:hover { background: #c9a48a; border-width: 2px; }
@supports (-moz-appearance: none) { html { scrollbar-color: #8a6e4c #26231f; scrollbar-width: thin; } }
`;
// "Pessoas" só entra na navegação quando data/estudo.json tem participantes (ver SecaoPessoas).
const SECOES = [
  { id: 'teste', rotulo: 'Teste' },
  { id: 'emulador', rotulo: 'Por dentro' },
  ...(TEM_ESTUDO ? [{ id: 'pessoas', rotulo: 'Pessoas' }] : []),
  { id: 'entrega', rotulo: 'Pedido × entregue' },
];

export function PaginaAuditoria() {
  const vivo = useAoVivo();
  // Altura real da navegação, medida (muda com a quebra de linha no celular). A dobra da seção 01 e a
  // faixa "Como usar" ocupam "a janela menos isto": com um número fixo sobrava uma tira clara da faixa
  // seguinte espiando no pé da primeira tela.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const medir = () => document.documentElement.style.setProperty('--altura-nav', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const secaoAtual = useSecaoVisivel();

  return (
    // overflow-x-clip (e não hidden): corta a abóbada de borda a borda sem virar contêiner de
    // rolagem, para a navegação continuar "sticky".
    <div className="palco pagina-auditoria min-h-dvh overflow-x-clip">
      <style>{BARRA_DE_ROLAGEM}</style>
      <nav ref={nav} className="sticky top-0 z-40 border-b border-white/10 bg-cacau-900/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1840px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 xl:px-10">
          {/* A marca precisa aparecer: logo maior que o resto do cabeçalho, com um fio separando o rótulo do desafio. */}
          <a href="#teste" className="flex items-center gap-3.5">
            <LogoGlina altura={34} cor="#C9A48A" />
            <span className="h-6 w-px bg-white/20" aria-hidden />
            <span className="font-display text-[15px] font-medium tracking-[0.1em] text-creme-200 uppercase">Hacklab · D-08</span>
          </a>
          <div className="-mx-1 flex w-full items-center gap-1 overflow-x-auto whitespace-nowrap text-[13.5px] md:mx-0 md:w-auto">
            {SECOES.map((s, i) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className={`px-2.5 py-1 transition-colors ${secaoAtual === s.id ? 'bg-white/10 text-creme-50' : 'text-cacau-300 hover:text-creme-50'}`}
              >
                <span className="mr-1 font-numero text-[11px] text-cacau-500">0{i + 1}</span>
                {s.rotulo}
              </a>
            ))}
            <span className="mx-2 hidden h-4 w-px bg-white/15 md:inline-block" />
            <a className="px-2 py-1 text-cacau-300 hover:text-creme-50" href={`${REPO}#readme`} target="_blank" rel="noreferrer">
              Documentação ↗
            </a>
            <a className="px-2 py-1 text-cacau-300 hover:text-creme-50" href={REPO} target="_blank" rel="noreferrer">
              Código ↗
            </a>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-[1840px] px-4 pb-10 sm:px-6 xl:px-10">
        <SecaoTeste vivo={vivo} />
        {/* Tutorial curto: como ler o diagrama ao vivo, o registro e o Tente quebrar. */}
        <SecaoComoUsar />
        <SecaoEmulador vivo={vivo} />
        <SecaoPessoas />
        <SecaoEntrega placar={vivo.placar} numero={TEM_ESTUDO ? '04' : '03'} />

        <footer className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-cacau-300">
          <span>Hacklab Glina 2026 · Desafio 08 · dados, pagamentos e cotas fictícios · rede de teste ({vivo.placar?.rede ?? '…'})</span>
          <span className="flex gap-4">
            <a href={`${REPO}/blob/main/docs/USO-DE-IA.md`} target="_blank" rel="noreferrer" className="hover:text-creme-50">
              Uso de IA
            </a>
            <Link href="/palco-classico" className="hover:text-creme-50">
              Painel clássico
            </Link>
            <Link href="/app" className="hover:text-creme-50">
              Abrir o app
            </Link>
          </span>
        </footer>
      </main>
    </div>
  );
}

/** Qual seção está no meio da tela, para destacar na navegação. */
function useSecaoVisivel() {
  const [atual, setAtual] = useState('teste');
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) if (e.isIntersecting) setAtual(e.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const s of SECOES) {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, []);
  return atual;
}
