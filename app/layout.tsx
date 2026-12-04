import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Tradutor } from '@/components/Tradutor';

// Identidade "Linha", alinhada à marca Glina (glina.tech):
// Poppins na marca, nos títulos, nos botões e no texto corrido; Newsreader nos rótulos editoriais;
// Saira nos números. (A Atkinson Hyperlegible saiu: o zero cortado dela atrapalhava a leitura de valores.)
// As fontes vêm dos pacotes Fontsource (licença OFL-1.1), instalados com o resto das dependências:
// o build não baixa nada do Google Fonts, então uma falha de rede lá não derruba o CI nem o deploy.
// O next/font/local exige os caminhos escritos por extenso (sem laço nem função).
const marca = localFont({
  variable: '--fonte-marca',
  src: [
    { path: '../node_modules/@fontsource/poppins/files/poppins-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../node_modules/@fontsource/poppins/files/poppins-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../node_modules/@fontsource/poppins/files/poppins-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../node_modules/@fontsource/poppins/files/poppins-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
});
const serifa = localFont({
  variable: '--fonte-serifa',
  adjustFontFallback: 'Times New Roman',
  src: [
    { path: '../node_modules/@fontsource/newsreader/files/newsreader-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../node_modules/@fontsource/newsreader/files/newsreader-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
});
const titulo = localFont({
  variable: '--fonte-titulo',
  src: [
    { path: '../node_modules/@fontsource/saira/files/saira-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../node_modules/@fontsource/saira/files/saira-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../node_modules/@fontsource/saira/files/saira-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../node_modules/@fontsource/saira/files/saira-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
});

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
    <html lang="pt-BR" suppressHydrationWarning className={`${marca.variable} ${serifa.variable} ${titulo.variable} h-full antialiased`}>
      {/* suppressHydrationWarning: extensões do navegador (tradutores, bloqueadores) marcam o <body> antes
          do React carregar; isso só silencia atributos extras do próprio <body>, não erros das páginas. */}
      <head>
        {/* Inglês escolhido: esconde a página até o tradutor passar (evita piscar em português). Se o
            JavaScript falhar, o CSS mostra a página mesmo assim depois de 1,5 s. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var q=new URLSearchParams(location.search).get('lang');if(q==='en'||(q!=='pt'&&localStorage.getItem('glina-idioma')==='en'))document.documentElement.classList.add('idioma-en')}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full" suppressHydrationWarning>
        {children}
        <Tradutor />
      </body>
    </html>
  );
}
