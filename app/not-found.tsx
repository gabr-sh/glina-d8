import type { Metadata } from 'next';
import Link from 'next/link';
import { Lina } from '@/components/Lina';
import { LogoGlina } from '@/components/linha';

export const metadata: Metadata = { title: 'Glina · Página não encontrada' };

// Link errado, comprovante que não existe, endereço digitado pela metade: em vez da página padrão
// (escura e em inglês), a Lina explica e oferece o caminho de volta.
export default function NaoEncontrada() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col px-[22px] pb-8" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
      <header className="mb-6 flex min-h-[52px] items-center">
        <LogoGlina altura={26} />
      </header>
      <main className="flex flex-1 flex-col">
        <div className="flex justify-center">
          <Lina pose="pensando" tamanho={170} />
        </div>
        <h1 className="l-titulo mt-4">
          Não achamos
          <br />
          <span className="tom">esta página.</span>
        </h1>
        <p className="l-texto mt-3">O link pode estar incompleto ou ter sido digitado errado. Suas cotas e seus comprovantes continuam no Início.</p>
        <div className="mt-auto space-y-3 pt-8">
          <Link href="/app/cotas" className="botao-principal">
            Ir para o início
          </Link>
          <Link href="/" className="botao-secundario">
            Ver a página do projeto
          </Link>
        </div>
      </main>
      <footer className="mt-8 text-center text-[12px] leading-snug text-cacau-500">Demonstração do Hacklab Glina 2026 · valores e pagamentos fictícios</footer>
    </div>
  );
}
