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
    <div className="mx-auto flex min-h-dvh max-w-[460px] flex-col px-[22px] py-8">
      <div className="flex justify-center">
        <Lina pose="explicando" tamanho={170} />
      </div>
      <h1 className="l-titulo mt-2">Abra no {iphone ? 'Safari' : 'seu navegador'}</h1>
      <p className="l-texto mt-3 text-[17px]">
        Você abriu o link pelo navegador do {app}, que não deixa usar o rosto ou a digital em sites. É rapidinho:
      </p>
      <ol className="mt-5 border-t-[1.5px] border-tinta text-[17px]">
        <li className="flex gap-3 border-b border-cacau-300 py-3">
          <span className="w-4 font-display font-semibold">1</span>
          <span>
            Toque nos <b>três pontinhos</b> (⋯) no canto da tela
          </span>
        </li>
        <li className="flex gap-3 border-b border-cacau-300 py-3">
          <span className="w-4 font-display font-semibold">2</span>
          <span>
            Escolha <b>{iphone ? 'Abrir no Safari' : 'Abrir no navegador'}</b>
          </span>
        </li>
      </ol>
      <p className="mt-6 text-[15px] text-tinta-suave">Ou copie o endereço e cole no {iphone ? 'Safari' : 'navegador'}:</p>
      <button
        className="botao-secundario mt-2 break-all font-mono text-[14px]"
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
