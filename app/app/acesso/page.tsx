import type { Metadata } from 'next';
import Link from 'next/link';
import { Lina } from '@/components/Lina';

export const metadata: Metadata = { title: 'Glina · E se eu perder o celular?' };

// Perda de acesso, explicada com honestidade — inclusive o que ainda não está resolvido.
export default function PaginaAcesso() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[460px] px-5 py-6">
      <Link href="/app/cotas" className="text-[16px] text-tinta-suave">
        ← Voltar
      </Link>
      <div className="mt-4 flex justify-center">
        <Lina pose="explicando" tamanho={120} />
      </div>
      <h1 className="font-display text-[28px] font-extrabold leading-tight">E se eu perder o celular?</h1>
      <div className="mt-5 space-y-5 text-[17px] leading-snug">
        <section>
          <h2 className="font-bold">Trocou de iPhone? Continua tudo aí.</h2>
          <p className="mt-1 text-tinta-suave">
            Seu acesso fica guardado nas Chaves do iCloud, protegido pela sua conta Apple. No aparelho novo, entre com a mesma conta Apple, abra a Glina e
            toque em <b>Já tenho acesso · Entrar</b>. Seu rosto confirma que é você e suas cotas aparecem.
          </p>
        </section>
        <section>
          <h2 className="font-bold">Perdeu o celular?</h2>
          <p className="mt-1 text-tinta-suave">
            Quem achar o aparelho não consegue mexer nas suas cotas: cada autorização exige o seu rosto ou digital. Bloqueie o aparelho pelo Buscar e
            continue em outro com a mesma conta Apple.
          </p>
        </section>
        <section>
          <h2 className="font-bold">E se eu perder também a conta Apple?</h2>
          <p className="mt-1 text-tinta-suave">
            Este é o caso que ainda não resolvemos nesta demonstração, e preferimos dizer isso claramente. No produto, a proposta é ter
            <b> pessoas de confiança</b> que você escolhe (por exemplo, um familiar e a própria Glina) e que, juntas e depois de um prazo de espera, podem
            ajudar a trocar o seu acesso — sem nunca poder resgatar por você.
          </p>
        </section>
        <section className="rounded-2xl bg-creme-50 p-4 ring-1 ring-creme-300">
          <h2 className="font-bold">O que nunca vamos te pedir</h2>
          <p className="mt-1 text-tinta-suave">Senha, lista de palavras secretas ou código por mensagem para autorizar um resgate.</p>
        </section>
      </div>
    </div>
  );
}
