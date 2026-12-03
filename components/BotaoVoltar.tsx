'use client';

// "← Voltar" para páginas que podem ser abertas por um link compartilhado: se a pessoa veio de outra
// tela do app, volta para ela; se abriu o link direto, leva para um destino seguro.

export function BotaoVoltar({ destino = '/app/cotas', className = '' }: { destino?: string; className?: string }) {
  function voltar() {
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
  return (
    <button onClick={voltar} className={`font-display text-[16px] font-medium ${className}`}>
      ← Voltar
    </button>
  );
}
