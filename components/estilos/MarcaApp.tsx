'use client';

import { useEffect } from 'react';
import { ROLAGEM_CREME } from './rolagemCreme';

/** Marca o documento como "app do investidor" (barra de rolagem creme, também no celular emulado). */
export function MarcaApp() {
  useEffect(() => {
    document.documentElement.classList.add('app-glina');
    return () => document.documentElement.classList.remove('app-glina');
  }, []);
  return <style>{ROLAGEM_CREME}</style>;
}
