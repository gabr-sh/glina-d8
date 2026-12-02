import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MinhasCotas } from '@/components/jornada/MinhasCotas';

export const metadata: Metadata = { title: 'Glina · Minhas cotas' };

export default function PaginaCotas() {
  return (
    <Suspense>
      <MinhasCotas />
    </Suspense>
  );
}
