'use client';

// Página de auditoria para a banca: tudo o que é preciso para avaliar, mastigado, numa página só.
// 01 teste real (QR) · 02 celular emulado + raio-x ao vivo · 03 tente quebrar · 04 pessoas
// · 05 pedido × entregue + placar. Uma única sessão de demonstração liga as seções.

import { ROLAGEM_CREME } from '@/components/estilos/rolagemCreme';
import { DESTAQUE_CSS } from '@/components/estilos/destaque';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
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
      <style>{ROLAGEM_CREME}</style>
      <style>{DESTAQUE_CSS}</style>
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
      </main>

      <Creditos rede={vivo.placar?.rede} />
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

/**
 * Fecho da página: Glina × Supernova (a equipe) × Desafio Hacklab, numa faixa escura de borda a
 * borda. A logo da Supernova é o PNG sem fundo (public/marcas/supernova.png), em branco e laranja,
 * e por isso a faixa é sempre escura; a Glina entra no creme da navegação.
 */
function Creditos({ rede }: { rede?: string }) {
  return (
    <section aria-label="Créditos" className="relative mt-10 overflow-hidden border-t border-white/10 bg-cacau-950">
      {/* Órbitas ao fundo, no traço da logo da Supernova */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[1100px] -translate-x-1/2 -translate-y-1/2 opacity-60" aria-hidden>
        <div className="orbita-creditos absolute inset-0 rounded-[50%] border border-white/[0.06]" style={{ transform: 'rotate(-8deg)' }} />
        <div className="absolute inset-[70px] rotate-[-14deg] rounded-[50%] border border-pessego-400/[0.12]" />
        <div className="absolute inset-x-[220px] inset-y-[160px] rotate-[6deg] rounded-[50%] border border-[#F28C28]/[0.10]" />
      </div>

      <div className="relative mx-auto max-w-[1840px] px-4 py-16 sm:px-6 sm:py-20 xl:px-10">
        <p className="text-center l-editorial text-pessego-400">Hacklab Glina 2026 · Desafio 08</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-8 md:flex-row md:gap-12" data-testid="creditos-marcas">
          <div className="flex h-[96px] items-center">
            <LogoGlina altura={64} cor="#EAE6DC" />
          </div>
          <Vezes />
          <div className="flex h-[96px] items-center">
            <Image src="/marcas/supernova.png" alt="Supernova" width={646} height={264} className="h-[92px] w-auto" />
          </div>
          <Vezes />
          <div className="flex h-[96px] items-center">
            <SeloDesafio />
          </div>
        </div>
        <p className="mx-auto mt-10 max-w-[560px] text-center text-[15px] leading-relaxed text-cacau-300">
          Feito pela equipe <span className="font-semibold text-creme-50">Supernova</span> para o desafio da Glina: do Pix à cota em 60 segundos, sem
          esconder nada de quem avalia.
        </p>
      </div>

      <div className="relative border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-[1840px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[12.5px] text-cacau-500 sm:px-6 xl:px-10">
          <span>Dados, pagamentos e cotas fictícios · rede de teste: {rede ?? '…'}</span>
          <span>© 2026 Supernova</span>
        </div>
      </div>
    </section>
  );
}

function Vezes() {
  return (
    <span className="font-display text-[30px] font-light text-pessego-400/70" aria-hidden>
      ×
    </span>
  );
}

/** O desafio não tem logo própria: um selo tipográfico no mesmo traço da página. */
function SeloDesafio() {
  return (
    <div className="flex items-center gap-4 border border-creme-200/30 px-5 py-3">
      <span className="l-numero text-[54px] leading-none text-creme-50">08</span>
      <span className="h-12 w-px bg-creme-200/25" />
      <span className="leading-tight">
        <span className="block font-display text-[20px] font-semibold tracking-[0.14em] text-creme-50 uppercase">Hacklab</span>
        <span className="block text-[12px] uppercase tracking-[0.22em] text-pessego-300">Desafio Glina</span>
      </span>
    </div>
  );
}
