// Transição entre telas: a tela atual sai para um lado e a próxima entra pelo outro, como no iPhone.
// Usa o recurso nativo do navegador (View Transitions). Onde ele não existe, a troca é imediata.
// Os movimentos ficam em globals.css; quem pede "reduzir movimento" vê só um fade curto.

import { flushSync } from 'react-dom';

export type Direcao = 'frente' | 'tras';

type DocumentoComTransicao = Document & { startViewTransition?: (atualizar: () => void) => unknown };

export function transicionar(mudar: () => void, direcao: Direcao = 'frente') {
  const trocar = () => {
    mudar();
    window.scrollTo(0, 0);
  };
  const doc = document as DocumentoComTransicao;
  if (!doc.startViewTransition) {
    trocar();
    return;
  }
  document.documentElement.dataset.direcao = direcao;
  doc.startViewTransition(() => flushSync(trocar));
}
