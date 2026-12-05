'use client';

// O texto muda conforme o celular: no iPhone, o acesso vive nas Chaves do iCloud; no Android,
// no Gerenciador de senhas do Google. O iPhone (a persona do desafio) é o texto padrão.

import { useEffect, useState } from 'react';
import { sistemaDoAparelho } from '@/lib/cliente/navegador';

const TEXTOS = {
  iphone: {
    onde: 'Seu acesso fica guardado nas Chaves do iCloud, protegido pela sua conta Apple. No aparelho novo, entre com a mesma conta Apple, abra a Glina e toque em',
    confirma: 'Seu rosto ou sua digital confirma que é você e suas cotas aparecem.',
    bloqueio: 'Bloqueie o aparelho pelo app Buscar e continue em outro com a mesma conta Apple.',
    conta: 'Perdeu também a conta Apple?',
  },
  android: {
    onde: 'Seu acesso fica guardado no Gerenciador de senhas do Google, protegido pela sua conta Google. No aparelho novo, entre com a mesma conta Google, abra a Glina e toque em',
    confirma: 'Sua digital confirma que é você e suas cotas aparecem.',
    bloqueio: 'Bloqueie o aparelho pelo Encontre Meu Dispositivo, do Google, e continue em outro com a mesma conta Google.',
    conta: 'Perdeu também a conta Google?',
  },
};

// Três cartões curtos, do caso mais comum ao mais raro. Sem termos técnicos: o último leva ao kit.
export function PerdaDoCelular() {
  const [sistema, setSistema] = useState<'iphone' | 'android'>('iphone');
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sistemaDoAparelho(navigator.userAgent) === 'android') setSistema('android');
  }, []);
  const t = TEXTOS[sistema];
  return (
    <div className="mt-6 space-y-3 text-[17px] leading-snug" data-testid="perda-cartoes">
      <section className="border-[1.5px] border-tinta p-4">
        <h2 className="l-rotulo">Trocou de celular?</h2>
        <p className="mt-1 text-tinta-suave">
          Continua tudo aí. {t.onde} <b>Já tenho acesso · Entrar</b>. {t.confirma}
        </p>
      </section>
      <section className="border-[1.5px] border-tinta p-4">
        <h2 className="l-rotulo">Perdeu ou foi roubado?</h2>
        <p className="mt-1 text-tinta-suave">
          Quem achar o aparelho não consegue mexer nas suas cotas: cada autorização exige o seu rosto ou a sua digital. {t.bloqueio}
        </p>
      </section>
      <section className="border-[1.5px] border-tinta p-4">
        <h2 className="l-rotulo">{t.conta}</h2>
        <p className="mt-1 text-tinta-suave">
          Com o seu kit de emergência, uma folha impressa ou salva em PDF, você volta à mesma conta, com as mesmas cotas. A Glina confere a sua identidade e
          há uma espera de segurança: se o pedido não for seu, dá para cancelar. Ninguém consegue mexer nas suas cotas sozinho, nem a Glina.
        </p>
        <a href="#kit" className="botao-secundario mt-3" data-testid="ir-para-kit">
          Criar meu kit
        </a>
      </section>
      <section className="l-escuro p-4">
        <h2 className="l-rotulo text-pessego-300">O que nunca vamos te pedir</h2>
        <p className="mt-1 text-creme-200">Senha, lista de palavras secretas ou código por mensagem para autorizar um resgate.</p>
      </section>
    </div>
  );
}
