// Transição entre telas: a tela atual sai para um lado e a próxima entra pelo outro, como no iPhone.
// Usa o recurso nativo do navegador (View Transitions). Onde ele não existe, a troca é imediata.
// Os movimentos ficam em globals.css; quem pede "reduzir movimento" vê só um fade curto.

import { flushSync } from 'react-dom';

export type Direcao = 'frente' | 'tras';

type TransicaoDeTela = { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> };
type DocumentoComTransicao = Document & { startViewTransition?: (atualizar: () => void) => TransicaoDeTela | undefined };

const ignorar = () => {};

export function transicionar(mudar: () => void, direcao: Direcao = 'frente') {
  const trocar = () => {
    mudar();
    window.scrollTo(0, 0);
  };
  const doc = document as DocumentoComTransicao;
  // Dentro de um iframe (o celular emulado da página de auditoria), a View Transition derruba a
  // aba do Chromium. Lá a troca é imediata; no celular e no navegador normal, nada muda.
  if (!doc.startViewTransition || emIframe()) {
    trocar();
    return;
  }
  document.documentElement.dataset.direcao = direcao;
  const t = doc.startViewTransition(() => flushSync(trocar));
  // Duas trocas seguidas (ex.: "registrando" → recibo) cancelam a animação anterior. Isso é normal:
  // a tela muda do mesmo jeito; só evitamos o erro "Transition was skipped" no console.
  t?.ready?.catch(ignorar);
  t?.finished?.catch(ignorar);
  t?.updateCallbackDone?.catch(ignorar);
}

function emIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true; // acesso ao topo bloqueado: só acontece dentro de iframe de outra origem
  }
}
