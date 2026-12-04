'use client';

// Página de auditoria para a banca: tudo o que é preciso para avaliar, mastigado, numa página só.
// 01 teste real (QR) · 02 celular emulado + raio-x ao vivo · 03 tente quebrar · 04 pessoas
// · 05 pedido × entregue + placar. Uma única sessão de demonstração liga as seções.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogoGlina } from '@/components/linha';
import { SecaoEmulador } from './SecaoEmulador';
import { SecaoEntrega } from './SecaoEntrega';
import { SecaoFalhas } from './SecaoFalhas';
import { SecaoPessoas, TEM_ESTUDO } from './SecaoPessoas';
import { SecaoTeste } from './SecaoTeste';
import { useAoVivo } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';
// "Pessoas" só entra na navegação quando data/estudo.json tem participantes (ver SecaoPessoas).
const SECOES = [
  { id: 'teste', rotulo: 'Teste' },
  { id: 'emulador', rotulo: 'Por dentro' },
  { id: 'falhas', rotulo: 'Tente quebrar' },
  ...(TEM_ESTUDO ? [{ id: 'pessoas', rotulo: 'Pessoas' }] : []),
  { id: 'entrega', rotulo: 'Pedido × entregue' },
];

export function PaginaAuditoria() {
  const vivo = useAoVivo();
  const secaoAtual = useSecaoVisivel();

  return (
    <div className="palco pagina-auditoria min-h-dvh">
      <nav className="sticky top-0 z-40 border-b border-white/10 bg-cacau-900/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1840px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 xl:px-10">
          <a href="#teste" className="flex items-center gap-2.5">
            <LogoGlina altura={22} cor="#C9A48A" />
            <span className="font-display text-[14px] font-medium tracking-[0.08em] text-creme-200 uppercase">Hacklab · D-08</span>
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
        <SecaoEmulador vivo={vivo} />
        <SecaoFalhas vivo={vivo} />
        <SecaoPessoas />
        <SecaoEntrega placar={vivo.placar} numero={TEM_ESTUDO ? '05' : '04'} />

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
