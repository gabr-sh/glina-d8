'use client';

// "← Voltar" para páginas que podem ser abertas por um link compartilhado: se a pessoa veio de outra
// tela do app, volta para ela; se abriu o link direto, leva para um destino seguro.

/** Volta para a tela anterior do app; aberto por link direto (sem tela anterior), vai para `destino`. */
export function voltarOuIr(destino: string) {
  // Navegações dentro do app não mudam o "referrer"; por isso o app marca a aba quando é usado.
  let marcado = false;
  try {
    marcado = sessionStorage.getItem('glina-no-app') === '1';
  } catch {
    /* ok */
  }
  const veioDoApp = (marcado || document.referrer.startsWith(location.origin)) && history.length > 1;
  if (veioDoApp) history.back();
  else location.href = destino;
}

export function BotaoVoltar({ destino = '/app/cotas', className = '' }: { destino?: string; className?: string }) {
  return (
    <button onClick={() => voltarOuIr(destino)} className={`font-display text-[16px] font-medium ${className}`}>
      ← Voltar
    </button>
  );
}
