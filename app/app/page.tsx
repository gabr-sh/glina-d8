import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Jornada } from '@/components/jornada/Jornada';

// Sempre a versão mais nova: sem isso, o "voltar" do navegador pode reabrir uma cópia antiga
// da página guardada no aparelho (com o código de uma publicação anterior).
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Glina · Investir' };

export default function PaginaApp() {
  return (
    <Suspense>
      <Jornada />
    </Suspense>
  );
}
