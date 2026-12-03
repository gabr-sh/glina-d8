import type { Metadata } from 'next';
import Link from 'next/link';
import { Lina } from '@/components/Lina';

export const metadata: Metadata = { title: 'Glina · E se eu perder o celular?' };

// Perda de acesso, explicada com honestidade — inclusive o que ainda não está resolvido.
export default function PaginaAcesso() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[460px] px-[22px] pb-10 pt-6">
      <Link href="/app/cotas" className="font-display text-[16px] font-medium text-tinta">
        ← Voltar
      </Link>
      <div className="mt-4 flex justify-center">
        <Lina pose="explicando" tamanho={170} />
      </div>
      <h1 className="l-titulo mt-2">
        E se eu perder
        <br />
        <span className="tom">o celular?</span>
      </h1>
      <div className="mt-6 space-y-5 border-t-[1.5px] border-tinta pt-4 text-[17px] leading-snug">
        <section>
          <h2 className="l-rotulo">Trocou de iPhone? Continua tudo aí.</h2>
          <p className="mt-1 text-tinta-suave">
            Seu acesso fica guardado nas Chaves do iCloud, protegido pela sua conta Apple. No aparelho novo, entre com a mesma conta Apple, abra a Glina e
            toque em <b>Já tenho acesso · Entrar</b>. Seu rosto confirma que é você e suas cotas aparecem.
          </p>
        </section>
        <section>
          <h2 className="l-rotulo">Perdeu o celular?</h2>
          <p className="mt-1 text-tinta-suave">
            Quem achar o aparelho não consegue mexer nas suas cotas: cada autorização exige o seu rosto ou digital. Bloqueie o aparelho pelo Buscar e
            continue em outro com a mesma conta Apple.
          </p>
        </section>
        <section>
          <h2 className="l-rotulo">E se eu perder também a conta Apple?</h2>
          <p className="mt-1 text-tinta-suave">
            Este é o caso que ainda não resolvemos nesta demonstração, e preferimos dizer isso claramente. No produto, a proposta é ter
            <b> pessoas de confiança</b> que você escolhe (por exemplo, um familiar e a própria Glina) e que, juntas e depois de um prazo de espera, podem
            ajudar a trocar o seu acesso — sem nunca poder resgatar por você.
          </p>
        </section>
        <section className="l-escuro p-4">
          <h2 className="l-rotulo text-pessego-300">O que nunca vamos te pedir</h2>
          <p className="mt-1 text-creme-200">Senha, lista de palavras secretas ou código por mensagem para autorizar um resgate.</p>
        </section>
      </div>
    </div>
  );
}
