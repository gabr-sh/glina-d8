import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MinhasCotas } from '@/components/jornada/MinhasCotas';

// Sempre a versão mais nova: sem isso, o "voltar" do navegador pode reabrir uma cópia antiga
// da página guardada no aparelho (com o código de uma publicação anterior).
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Glina · Início' };

export default function PaginaCotas() {
  return (
    <Suspense>
      <MinhasCotas />
    </Suspense>
  );
}
