'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Lina } from '@/components/Lina';

// Navegadores dentro de outros apps (Instagram, Facebook…) bloqueiam o Face ID para sites.
function Conteudo() {
  const p = useSearchParams();
  const app = p.get('app') ?? 'deste aplicativo';
  const volta = p.get('volta') ?? '/app';
  const [url, setUrl] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(location.origin + (volta.startsWith('/') ? volta : '/app'));
  }, [volta]);
  const iphone = typeof navigator !== 'undefined' && /iPhone|iPad/i.test(navigator.userAgent);
  return (
    <div className="mx-auto flex min-h-dvh max-w-[460px] flex-col px-5 py-8">
      <div className="flex justify-center">
        <Lina pose="explicando" tamanho={130} />
      </div>
      <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight">Abra no {iphone ? 'Safari' : 'seu navegador'}</h1>
      <p className="mt-3 text-[17px] leading-snug text-tinta-suave">
        Você abriu o link pelo navegador do {app}, que não deixa usar o Face ID em sites. É rapidinho:
      </p>
      <ol className="mt-5 space-y-3 text-[17px]">
        <li>
          1. Toque nos <b>três pontinhos</b> (⋯) no canto da tela
        </li>
        <li>
          2. Escolha <b>{iphone ? 'Abrir no Safari' : 'Abrir no navegador'}</b>
        </li>
      </ol>
      <p className="mt-6 text-[15px] text-tinta-suave">Ou copie o endereço e cole no {iphone ? 'Safari' : 'navegador'}:</p>
      <button
        className="botao-secundario mt-2 font-mono text-[14px]"
        onClick={() =>
          navigator.clipboard
            ?.writeText(url)
            .then(() => setCopiado(true))
            .catch(() => {})
        }
      >
        {copiado ? 'Endereço copiado ✓' : url || 'Copiar endereço'}
      </button>
    </div>
  );
}

export default function AbrirNoSafari() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
