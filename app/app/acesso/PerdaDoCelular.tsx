'use client';

// O texto muda conforme o celular: no iPhone, o acesso vive nas Chaves do iCloud; no Android,
// no Gerenciador de senhas do Google. O iPhone (a persona do desafio) é o texto padrão.

import { useEffect, useState } from 'react';
import { sistemaDoAparelho } from '@/lib/cliente/navegador';

const TEXTOS = {
  iphone: {
    trocou: 'Trocou de iPhone? Continua tudo aí.',
    onde: 'Seu acesso fica guardado nas Chaves do iCloud, protegido pela sua conta Apple. No aparelho novo, entre com a mesma conta Apple, abra a Glina e toque em',
    confirma: 'Seu rosto ou sua digital confirma que é você e suas cotas aparecem.',
    bloqueio: 'Bloqueie o aparelho pelo app Buscar e continue em outro com a mesma conta Apple.',
    conta: 'E se eu perder também a conta Apple?',
  },
  android: {
    trocou: 'Trocou de celular? Continua tudo aí.',
    onde: 'Seu acesso fica guardado no Gerenciador de senhas do Google, protegido pela sua conta Google. No aparelho novo, entre com a mesma conta Google, abra a Glina e toque em',
    confirma: 'Sua digital confirma que é você e suas cotas aparecem.',
    bloqueio: 'Bloqueie o aparelho pelo Encontre Meu Dispositivo, do Google, e continue em outro com a mesma conta Google.',
    conta: 'E se eu perder também a conta Google?',
  },
};

export function PerdaDoCelular() {
  const [sistema, setSistema] = useState<'iphone' | 'android'>('iphone');
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sistemaDoAparelho(navigator.userAgent) === 'android') setSistema('android');
  }, []);
  const t = TEXTOS[sistema];
  return (
    <div className="mt-6 space-y-5 border-t-[1.5px] border-tinta pt-4 text-[17px] leading-snug">
      <section>
        <h2 className="l-rotulo">{t.trocou}</h2>
        <p className="mt-1 text-tinta-suave">
          {t.onde} <b>Já tenho acesso · Entrar</b>. {t.confirma}
        </p>
      </section>
      <section>
        <h2 className="l-rotulo">Perdeu o celular?</h2>
        <p className="mt-1 text-tinta-suave">
          Quem achar o aparelho não consegue mexer nas suas cotas: cada autorização exige o seu rosto ou a sua digital. {t.bloqueio}
        </p>
      </section>
      <section>
        <h2 className="l-rotulo">{t.conta}</h2>
        <p className="mt-1 text-tinta-suave">
          Duas proteções a mais, que você ativa abaixo. <b>Outro aparelho</b>: uma segunda chave da mesma conta (outro celular, um computador). E a{' '}
          <b>recuperação de emergência</b>: 2 de 3 guardiões que você escolhe (sua chave de emergência, uma pessoa de confiança e a Verificação Glina)
          podem trocar a chave perdida por uma nova, depois de uma espera em que as cotas ficam paradas e você pode cancelar. Nenhum guardião consegue
          resgatar por você, nem a Glina.
        </p>
      </section>
      <section className="l-escuro p-4">
        <h2 className="l-rotulo text-pessego-300">O que nunca vamos te pedir</h2>
        <p className="mt-1 text-creme-200">Senha, lista de palavras secretas ou código por mensagem para autorizar um resgate.</p>
      </section>
    </div>
  );
}
