import { MarcaApp } from '@/components/estilos/MarcaApp';

// Vale para todas as telas do app (/app, /app/cotas, /app/acesso, /app/recuperar): só acrescenta o
// estilo da barra de rolagem; o resto do layout continua o da raiz.
export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarcaApp />
      {children}
    </>
  );
}
