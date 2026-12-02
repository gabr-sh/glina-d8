import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Jornada } from '@/components/jornada/Jornada';

export const metadata: Metadata = { title: 'Glina · Investir' };

export default function PaginaApp() {
  return (
    <Suspense>
      <Jornada />
    </Suspense>
  );
}
