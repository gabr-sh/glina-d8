'use client';

// O texto assinado é o português, gerado e conferido no servidor: ele não é traduzido no lugar.
// Em inglês, mostramos embaixo uma tradução só de apoio.
import { useIdioma } from '@/lib/cliente/idioma';
import { traduzir } from './Tradutor';

export function GlosaAssinada({ texto, className = '' }: { texto: string; className?: string }) {
  const idioma = useIdioma();
  if (idioma !== 'en') return null;
  return (
    <p translate="no" className={`mt-2 text-[13px] leading-snug opacity-80 ${className}`} data-testid="glosa-assinada">
      <span className="font-semibold">Translation for reference. You sign the Portuguese text above: </span>
      {traduzir(texto) ?? texto}
    </p>
  );
}
