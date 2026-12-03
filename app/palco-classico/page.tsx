import type { Metadata } from 'next';
import { Palco } from '@/components/palco/Palco';

// O painel original (estados, webhooks, caos e linha do tempo em colunas), mantido como plano B
// e para quem prefere a visão crua dos dados.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Glina · Painel clássico' };

export default function PalcoClassico() {
  return <Palco />;
}
