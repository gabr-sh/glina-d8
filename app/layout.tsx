import type { Metadata, Viewport } from 'next';
import { Newsreader, Poppins, Saira } from 'next/font/google';
import './globals.css';

// Identidade "Linha", alinhada à marca Glina (glina.tech):
// Poppins na marca, nos títulos, nos botões e no texto corrido; Newsreader nos rótulos editoriais;
// Saira nos números. (A Atkinson Hyperlegible saiu: o zero cortado dela atrapalhava a leitura de valores.)
const marca = Poppins({ variable: '--fonte-marca', subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });
const serifa = Newsreader({ variable: '--fonte-serifa', subsets: ['latin'], weight: ['400', '500'] });
const titulo = Saira({ variable: '--fonte-titulo', subsets: ['latin'], weight: ['300', '400', '500', '600'] });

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
  themeColor: '#F4F2ED',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${marca.variable} ${serifa.variable} ${titulo.variable} h-full antialiased`}>
      {/* suppressHydrationWarning: extensões do navegador (tradutores, bloqueadores) marcam o <body> antes
          do React carregar; isso só silencia atributos extras do próprio <body>, não erros das páginas. */}
      <body className="min-h-full" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
