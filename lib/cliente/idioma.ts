'use client';

// Idioma da interface (português ou inglês), para a banca internacional.
//
// Fica no localStorage com uma chave só (sem o sufixo do aparelho do ensaio): a página de auditoria
// e os celulares emulados (iframes da mesma origem) leem o mesmo valor, e o evento "storage" faz o
// iframe trocar junto quando a pessoa troca na página. "?lang=en" na URL também escolhe (útil para
// abrir um link direto em inglês; o QR da página não leva o idioma).

import { useSyncExternalStore } from 'react';

export type Idioma = 'pt' | 'en';

export const CHAVE_IDIOMA = 'glina-idioma';
const EVENTO = 'glina-idioma';

function ler(): Idioma {
  try {
    return localStorage.getItem(CHAVE_IDIOMA) === 'en' ? 'en' : 'pt';
  } catch {
    return 'pt';
  }
}

export function idiomaAtual(): Idioma {
  if (typeof window === 'undefined') return 'pt';
  return ler();
}

export function definirIdioma(idioma: Idioma) {
  try {
    localStorage.setItem(CHAVE_IDIOMA, idioma);
  } catch {
    /* navegação privada: vale só nesta página */
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Lê "?lang=en|pt" da URL, uma vez, e guarda. */
export function idiomaDaUrl() {
  if (typeof window === 'undefined') return;
  const p = new URLSearchParams(location.search).get('lang');
  if (p === 'en' || p === 'pt') {
    try {
      localStorage.setItem(CHAVE_IDIOMA, p);
    } catch {
      /* ignora */
    }
  }
}

function assinar(aoMudar: () => void) {
  const aoArmazenar = (e: StorageEvent) => {
    if (e.key === CHAVE_IDIOMA) aoMudar();
  };
  window.addEventListener('storage', aoArmazenar);
  window.addEventListener(EVENTO, aoMudar);
  return () => {
    window.removeEventListener('storage', aoArmazenar);
    window.removeEventListener(EVENTO, aoMudar);
  };
}

/** Idioma atual, reativo. No servidor e na hidratação é sempre "pt" (o HTML vem em português). */
export function useIdioma(): Idioma {
  return useSyncExternalStore(assinar, ler, () => 'pt');
}
