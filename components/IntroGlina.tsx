'use client';

// Intro do app: o "g" da Glina surge no centro, respira e se abre em "glina", letra por letra.
// Toda a animação é CSS (globals.css, "intro-*"), com a duração vinda de DURACAO_INTRO_MS.
// Toque na tela pula. Aparece uma vez por sessão do navegador; quem pede "reduzir movimento" vê
// só um fade curto; navegadores automatizados (testes) pulam direto.

import { useEffect, useRef, useState } from 'react';
import { LogoGlina } from '@/components/linha';

/** Duração total da intro, em milissegundos. Ajuste aqui. */
export const DURACAO_INTRO_MS = 3600;

const CHAVE = 'glina-intro-vista';
const COR = '#A0805A';

export function IntroGlina({ aoTerminar }: { aoTerminar: () => void }) {
  const [terminou, setTerminou] = useState(false);
  const [reduzido, setReduzido] = useState(false);
  const avisado = useRef(false);

  useEffect(() => {
    let quadro = 0;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const encerrar = () => {
      if (avisado.current) return;
      avisado.current = true;
      try {
        sessionStorage.setItem(CHAVE, '1');
      } catch {
        /* ok */
      }
      setTerminou(true);
      aoTerminar();
    };
    let jaVista = false;
    try {
      jaVista = sessionStorage.getItem(CHAVE) === '1';
    } catch {
      /* ok */
    }
    if (jaVista || navigator.webdriver) {
      quadro = requestAnimationFrame(encerrar);
    } else {
      const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      quadro = requestAnimationFrame(() => setReduzido(reduzir));
      relogio = setTimeout(encerrar, reduzir ? 1200 : DURACAO_INTRO_MS);
    }
    // Toque em qualquer lugar pula a intro.
    window.addEventListener('pointerdown', encerrar);
    return () => {
      cancelAnimationFrame(quadro);
      if (relogio) clearTimeout(relogio);
      window.removeEventListener('pointerdown', encerrar);
    };
  }, [aoTerminar]);

  if (terminou) {
    // Se o app ainda estiver carregando quando a intro acabar, fica só a logo respirando.
    return (
      <div className="flex min-h-dvh items-center justify-center bg-creme-100">
        <LogoGlina altura={44} className="pulso" />
      </div>
    );
  }

  return (
    <div
      className={`intro flex min-h-dvh items-center justify-center bg-creme-100 ${reduzido ? 'intro-reduzida' : ''}`}
      style={{ ['--intro' as string]: `${DURACAO_INTRO_MS}ms` }}
      aria-label="glina"
      role="img"
    >
      <svg viewBox="-3 -10 172 87" height={96} width={(96 * 172) / 87} aria-hidden className="overflow-visible">
        {/* o "g": anel, traço, arco e ponto, que começam centralizados na tela */}
        <g className="intro-g">
          <g fill="none" stroke={COR} strokeWidth="4.6">
            <circle cx="22" cy="30" r="17.5" />
            <path d="M22 12.5H39.5" />
            <path d="M6.5 56a15.5 15.5 0 0 0 31 0" />
          </g>
          <circle cx="22" cy="30" r="3.8" fill={COR} />
        </g>
        {/* "lina", desenhada traço a traço */}
        <g fill="none" stroke={COR} strokeWidth="4.6">
          <path className="intro-traco" style={{ ['--ordem' as string]: 0 }} pathLength={1} d="M56 47.5V-6" />
          <path className="intro-traco" style={{ ['--ordem' as string]: 1 }} pathLength={1} d="M72 47.5V12.5" />
          <path className="intro-traco" style={{ ['--ordem' as string]: 2 }} pathLength={1} d="M88 47.5V12.5" />
          <path className="intro-traco" style={{ ['--ordem' as string]: 2.6 }} pathLength={1} d="M88 30a15 15 0 0 1 30 0V47.5" />
          <path className="intro-traco" style={{ ['--ordem' as string]: 3.4 }} pathLength={1} d="M146 12.5a17.5 17.5 0 1 0 0.01 0" />
          <path className="intro-traco" style={{ ['--ordem' as string]: 4 }} pathLength={1} d="M163.5 12.5V47.5" />
        </g>
        <circle className="intro-ponto" cx="72" cy="1" r="3.4" fill={COR} />
      </svg>
    </div>
  );
}
