// Quando o app roda dentro do celular emulado da página de auditoria (iframe), ele avisa a página
// em que tela está. Assim o diagrama acende passos que não passam pelo servidor (criar o acesso,
// escolher o valor) e o avaliador vê o "onde estou" sem adivinhar. Fora do iframe, não faz nada.

export type AvisoDoApp = { fonte: 'glina-app'; area: 'compra' | 'resgate'; tela: string; em: number };

export function avisarPalco(area: AvisoDoApp['area'], tela: string) {
  if (typeof window === 'undefined' || window.parent === window) return;
  try {
    const aviso: AvisoDoApp = { fonte: 'glina-app', area, tela, em: Date.now() };
    window.parent.postMessage(aviso, window.location.origin);
  } catch {
    /* a página de fora pode não ser nossa: ignorar */
  }
}
