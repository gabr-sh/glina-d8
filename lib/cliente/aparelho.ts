'use client';

// Ensaio "Perdi o celular" (seção Por dentro): dois celulares emulados lado a lado na mesma aba, o
// antigo e o novo. Para serem aparelhos de verdade diferentes, cada um precisa da própria sessão e
// do próprio armazenamento. O palco dá um nome a cada iframe (window.name, que sobrevive às trocas
// de página dentro dele); aqui esse nome:
// - separa as chaves guardadas no navegador (localStorage) de cada aparelho;
// - vai num cabeçalho em toda chamada à própria API, e o servidor usa um cookie de sessão por aparelho;
// - desliga a biometria (o ensaio usa a chave de teste no navegador, sem pedir o rosto a quem assiste).
// Fora do ensaio (o app normal, ou o celular emulado de sempre), nada disso muda.

export type AparelhoDoEnsaio = 'antigo' | 'novo';

const PREFIXO = 'glina-aparelho-';
export const CABECALHO_APARELHO = 'x-glina-aparelho';

export const nomeDaJanela = (a: AparelhoDoEnsaio) => PREFIXO + a;

export function aparelhoDoEnsaio(): AparelhoDoEnsaio | null {
  if (typeof window === 'undefined') return null;
  const n = window.name.startsWith(PREFIXO) ? window.name.slice(PREFIXO.length) : '';
  return n === 'antigo' || n === 'novo' ? n : null;
}

/** Chave do localStorage deste aparelho (a mesma de sempre fora do ensaio). */
export function chaveDoAparelho(chave: string) {
  const a = aparelhoDoEnsaio();
  return a ? `${chave}@${a}` : chave;
}

// Instala uma vez, assim que o módulo carrega (antes de qualquer chamada do app).
if (typeof window !== 'undefined') {
  const a = aparelhoDoEnsaio();
  const w = window as Window & { __glinaAparelho?: boolean };
  if (a && !w.__glinaAparelho) {
    w.__glinaAparelho = true;
    const original = window.fetch.bind(window);
    window.fetch = (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(entrada instanceof Request ? entrada.url : String(entrada), location.href);
      // Só nas chamadas à própria Glina: um cabeçalho a mais num endereço de fora quebraria o CORS.
      if (url.origin !== location.origin) return original(entrada, init);
      const req = new Request(entrada, init);
      req.headers.set(CABECALHO_APARELHO, a);
      return original(req);
    };
  }
}
