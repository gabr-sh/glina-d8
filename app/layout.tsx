import type { Metadata, Viewport } from 'next';
import { Archivo, Inter } from 'next/font/google';
import './globals.css';

const titulo = Archivo({ variable: '--fonte-titulo', subsets: ['latin'], weight: ['600', '700', '800'] });
const texto = Inter({ variable: '--fonte-texto', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Glina · Do Pix à cota em 60 segundos',
  description:
    'Invista no exterior com Pix e receba suas cotas em menos de um minuto. Projeto do Hacklab Glina 2026, Desafio 08 — dados fictícios, rede de teste.',
  applicationName: 'Glina D-8',
  openGraph: {
    title: 'Do Pix à cota em 60 segundos',
    description: 'A engrenagem é nossa. O volante é seu.',
    locale: 'pt_BR',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f1915',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
