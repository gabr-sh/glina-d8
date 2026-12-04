import type { Metadata } from 'next';
import { Lina } from '@/components/Lina';
import { BotaoVoltar } from '@/components/BotaoVoltar';
import { PerdaDoCelular } from './PerdaDoCelular';
import { Protecao } from '@/components/jornada/Protecao';

// Sempre a versão mais nova: sem isso, o "voltar" do navegador pode reabrir uma cópia antiga
// da página guardada no aparelho (com o código de uma publicação anterior).
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Glina · E se eu perder o celular?' };

// Perda de acesso, explicada com honestidade — inclusive o que ainda não está resolvido.
export default function PaginaAcesso() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[460px] px-[22px] pb-10 pt-6">
      <BotaoVoltar destino="/app/cotas" className="text-tinta" />
      <div className="mt-4 flex justify-center">
        <Lina pose="explicando" tamanho={170} />
      </div>
      <h1 className="l-titulo mt-2">
        E se eu perder
        <br />
        <span className="tom">o celular?</span>
      </h1>
      <PerdaDoCelular />
      <Protecao />
    </div>
  );
}
