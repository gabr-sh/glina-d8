import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Recuperacao } from '@/components/jornada/Recuperacao';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Glina · Recuperar meu acesso' };

export default function PaginaRecuperar() {
  return (
    <Suspense>
      <Recuperacao />
    </Suspense>
  );
}
