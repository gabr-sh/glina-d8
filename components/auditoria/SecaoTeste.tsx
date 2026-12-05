'use client';

// Seção 1 · o teste real. É a primeira dobra da página e precisa caber inteira na tela, sem rolar:
// à esquerda, o desafio em uma frase; à direita, o cartão que convida o avaliador a fazer a jornada
// no próprio celular, como o investidor faria. O acompanhamento passo a passo (marcos, cronômetro,
// diagrama) mora na seção 02, logo abaixo; daqui só apontamos para lá.
//
// Hierarquia de propósito: um único botão cheio ("Fazer a jornada real"). Celular emulado e
// "abrir neste computador" ficam como alternativas de contorno, para quem está sem celular.

import { useEffect, useRef, useState } from 'react';
import { Lina } from '@/components/Lina';
import { Qr } from '@/components/Qr';
import { MapaDePontos } from './MapaDePontos';
import type { AoVivo } from './useAoVivo';
import { useIdioma } from '@/lib/cliente/idioma';
import { SeletorIdiomaDestaque } from '@/components/SeletorIdioma';

// Primeira dobra enxuta (~95 palavras): cada passo diz só o que fazer. O único complemento que
// fica é o do último, porque lembra que a jornada é cronometrada.
const PASSOS: { titulo: string; sub?: string }[] = [
  { titulo: 'Aponte a câmera do celular' },
  { titulo: 'Entre com o rosto ou a digital' },
  { titulo: 'Pague o Pix de teste e receba as cotas', sub: 'o cronômetro para no recibo' },
];

export function SecaoTeste({ vivo }: { vivo: AoVivo }) {
  // O celular de quem escaneia não tem o idioma escolhido aqui: ele vai no próprio link.
  const idioma = useIdioma();
  // O idioma vai sempre no link (pt ou en): sem isso, um celular que já abriu em inglês continuava em inglês
  // ao escanear o QR com a página em português.
  const linkQr = vivo.linkApp ? `${vivo.linkApp}&lang=${idioma}` : vivo.linkApp;
  return (
    // 100dvh menos a altura medida da navegação (--altura-nav, da PaginaAuditoria): a dobra inteira na
    // primeira tela, sem sobra, inclusive no Safari do iPhone, onde dvh acompanha a barra de endereço.
    <section id="teste" className="relative flex min-h-[calc(100dvh-var(--altura-nav,56px))] scroll-mt-20 flex-col">
      {/* Mapa-múndi de pontos atrás de toda a dobra, de borda a borda da janela (não só da coluna
          central, que para em 1840 px): a camada sai da coluna com "meia janela menos meia coluna".
          O que passa da largura útil (a barra de rolagem) é cortado pelo overflow-x-clip da página. */}
      <div className="pointer-events-none absolute inset-y-0 left-[calc(50%-50vw)] w-screen">
        <MapaDePontos alfa={0.4} />
      </div>
      {/* pb-20: espaço do convite fixo no pé da tela, para ele não cobrir os botões. */}
      <div className="relative grid flex-1 items-center gap-10 pb-20 pt-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14" data-conteudo-teste>
        <div className="flex flex-col gap-4">
          <SeletorIdiomaDestaque className="mb-1" />
          <p className="l-editorial text-pessego-400">Desafio 08 · Do Pix à cota em 60 segundos</p>
          <h1 className="font-display text-[clamp(34px,3.3vw,46px)] font-medium leading-[1.04] tracking-[-0.03em] text-creme-50">
            A engrenagem é nossa.
            <br />
            <span className="text-pessego-400">O volante é seu.</span>
          </h1>
          <p className="max-w-[540px] text-[15.5px] leading-relaxed text-creme-200">
            Pague com Pix e receba cotas de um fundo global em menos de um minuto, entrando com o rosto. Sem senha, sem 12 palavras,
            sem termos técnicos.
          </p>

          <div className="grid max-w-[600px] gap-3 sm:grid-cols-3">
            <Resumo titulo="Invisível" texto="a tecnologia trabalha calada" />
            <Resumo titulo="Consciente" texto="no resgate, só você decide" />
            <Resumo titulo="Auditável" texto="cada cota tem registro público" />
          </div>

          <div className="mt-1 flex flex-wrap gap-3 text-[15px]">
            {/* No computador o cartão já está ao lado; no celular ele fica embaixo e a âncora leva até ele. */}
            <a
              href="#jornada-real"
              className="inline-flex min-h-[44px] items-center gap-2 bg-pessego-500 px-5 font-display font-semibold text-tinta hover:bg-pessego-400"
            >
              Fazer a jornada real
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
            {/* Leva ao guia rápido (slides logo abaixo); o "Tente quebrar" já leva direto ao Por dentro. */}
            <a href="#como-usar" className="inline-flex min-h-[44px] items-center px-5 text-creme-100 ring-1 ring-white/25 hover:bg-white/5">
              Como usar em 1 minuto
            </a>
            <a href="#falhas" className="inline-flex min-h-[44px] items-center px-5 text-creme-100 ring-1 ring-white/25 hover:bg-white/5">
              Tente quebrar
            </a>
          </div>
        </div>

        <div id="jornada-real" className="flex scroll-mt-20 flex-col gap-4 border border-pessego-300/55 bg-[#34302A]/85 px-6 py-6 sm:px-7" data-testid="jornada-real">
          <div className="flex flex-col gap-1.5">
            <p className="l-editorial text-pessego-300">Conheça o app como o investidor</p>
            <h2 className="font-display text-[clamp(24px,2.1vw,29px)] font-medium leading-[1.12] tracking-[-0.02em] text-creme-50">
              Faça a jornada de verdade, no seu celular.
            </h2>
            <p className="text-[14.5px] leading-normal text-cacau-300">
              Rede de teste, nenhum cadastro.
            </p>
          </div>

          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className="bg-creme-100 p-2.5">
                {vivo.linkApp ? <div data-testid="qr-jornada" data-link={linkQr}><Qr texto={linkQr} tamanho={196} claro="#F4F2ED" rotulo="QR Code para abrir a jornada no celular" /></div> : <div className="h-[196px] w-[196px]" />}
              </div>
              <span className="font-mono text-[12px] text-cacau-500">sessão {vivo.sessao ?? '……'}</span>
            </div>
            <div className="flex flex-col gap-4">
              <ol className="flex flex-col gap-3">
                {PASSOS.map((p, i) => (
                  <li key={p.titulo} className="flex items-baseline gap-3.5">
                    <span className="font-numero text-[26px] font-light leading-none text-pessego-500">{i + 1}</span>
                    <span>
                      <span className="block text-[15px] font-semibold text-creme-50">{p.titulo}</span>
                      {p.sub && <span className="text-[13px] text-cacau-300">{p.sub}</span>}
                    </span>
                  </li>
                ))}
              </ol>
              {/* A Lina, mascote oficial da Glina (a mesma que guia o investidor no app), convida o
                  avaliador a fazer o teste no papel de cliente. O balão aponta para ela. */}
              <div className="flex items-end gap-2.5" data-testid="fala-lina-teste">
                <Lina pose="ola" tamanho={84} className="shrink-0" />
                {/* Balão de fala (mesmo formato do da oficina, no Por dentro): rabicho curvo até a Lina. */}
                <p className="relative mb-2 ml-2 max-w-[300px] rounded-[18px] bg-creme-100 px-4 py-2.5 text-[13.5px] leading-snug text-tinta">
                  <svg className="absolute -left-[13px] bottom-2.5" width="18" height="20" viewBox="0 0 18 20" aria-hidden>
                    <path d="M18 1 Q10 7 0 17 Q12 15 18 12 Z" fill="#F4F2ED" />
                  </svg>
                  <span className="relative">
                    Teste como um cliente de verdade: aponte a câmera e faça a compra. Eu cuido do cronômetro.
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <p className="text-[13.5px] text-cacau-300" data-testid="dica-email">
              <b className="font-semibold text-creme-100">Sem celular por perto?</b> No app, “Testar com e-mail” dispensa o rosto.
            </p>
            <div className="flex flex-wrap gap-2 text-[14px]">
              <a
                href={vivo.linkApp || '/app'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center px-3.5 text-creme-50 ring-1 ring-white/25 hover:bg-white/5"
                data-testid="abrir-neste-computador"
              >
                Abrir neste computador ↗
              </a>
              <a href="#emulador" className="inline-flex min-h-[44px] items-center px-3.5 text-creme-50 ring-1 ring-white/25 hover:bg-white/5">
                Usar o celular emulado ↓
              </a>
            </div>
          </div>
        </div>
      </div>

      <ConviteRolar />
    </section>
  );
}

/**
 * Convite para descer. Fica preso no pé da janela e vai sumindo conforme a
 * página rola: em ~240 px já desapareceu. A opacidade é escrita direto no elemento, dentro de um
 * requestAnimationFrame, para não renderizar o React a cada evento de rolagem.
 */
type ModoConvite = 'cheio' | 'compacto' | 'canto';

/** Folga, em px, entre o fim do conteúdo da seção 01 e o pé da janela, com a página no topo. */
function folgaAbaixoDoConteudo() {
  const grade = document.querySelector('[data-conteudo-teste]');
  if (!grade) return Infinity;
  let fim = 0;
  for (const filho of Array.from(grade.children)) fim = Math.max(fim, filho.getBoundingClientRect().bottom + window.scrollY);
  return window.innerHeight - fim;
}

function ConviteRolar() {
  const ref = useRef<HTMLAnchorElement>(null);
  // O convite fica fixo no pé da tela (desce com a página, troca de cor na faixa clara e some ao rolar),
  // mas o tamanho se adapta à folga que sobra embaixo do conteúdo em cada tela:
  // folga grande → frase + seta como antes; folga curta → frase curta e menor;
  // sem folga → só a seta, no canto direito, para nunca cobrir os botões nem o cartão do QR.
  const [modo, setModo] = useState<ModoConvite>('cheio');
  const modoRef = useRef<ModoConvite>('cheio');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let quadro = 0;
    const atualizar = () => {
      quadro = 0;
      const o = Math.max(0, 1 - window.scrollY / 240);
      el.style.opacity = String(o);
      el.style.transform = modoRef.current === 'canto' ? `translate(0px, ${(1 - o) * 12}px)` : `translate(-50%, ${(1 - o) * 12}px)`;
      // Invisível não pode continuar clicável por cima do conteúdo.
      el.style.pointerEvents = o < 0.1 ? 'none' : 'auto';
      el.tabIndex = o < 0.1 ? -1 : 0;
      // Quando a faixa clara do "Como usar" chega por baixo do convite, letras e seta passam para o
      // marrom da página (creme sobre creme sumia).
      const faixa = document.getElementById('como-usar');
      const r = el.getBoundingClientRect();
      el.dataset.claro = faixa && faixa.getBoundingClientRect().top < r.top + r.height / 2 ? 'sim' : 'nao';
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar);
    };
    // A medida usa a posição na página (não na janela), então o modo não muda enquanto a pessoa rola.
    const medir = () => {
      const folga = folgaAbaixoDoConteudo();
      const novo: ModoConvite = folga >= 120 ? 'cheio' : folga >= 72 ? 'compacto' : 'canto';
      if (novo !== modoRef.current) {
        modoRef.current = novo;
        setModo(novo);
      }
      atualizar();
    };
    const primeiro = requestAnimationFrame(medir);
    const grade = document.querySelector('[data-conteudo-teste]');
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => requestAnimationFrame(medir)) : null;
    if (grade && obs) obs.observe(grade);
    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      cancelAnimationFrame(primeiro);
      obs?.disconnect();
      window.removeEventListener('scroll', aoRolar);
      window.removeEventListener('resize', medir);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, []);

  const canto = modo === 'canto';
  const posicao = canto
    ? 'bottom-4 right-3 p-2'
    : modo === 'compacto'
      ? 'bottom-3 left-1/2 gap-1 px-4 py-2 text-[15px]'
      : 'bottom-6 left-1/2 gap-1.5 px-6 py-3 text-[19px]';
  const tamanhoSeta = canto ? 34 : modo === 'compacto' ? 22 : 30;

  return (
    <a
      ref={ref}
      href="#emulador"
      // Sem classe de translate aqui: no Tailwind 4 ela vira a propriedade CSS `translate`, que somava
      // com o `transform` escrito pelo efeito e empurrava o convite meia largura para a esquerda.
      // A centralização fica só no transform (definido já na primeira renderização, em style).
      style={{ transform: canto ? 'translate(0px, 0px)' : 'translate(-50%, 0px)' }}
      aria-label={canto ? 'Role para conhecer a arquitetura' : undefined}
      className={`group fixed z-30 flex flex-col items-center font-medium tracking-[0.01em] text-creme-100 transition-colors hover:text-creme-50 data-[claro=sim]:text-pessego-700 data-[claro=sim]:hover:text-tinta ${posicao}`}
      data-testid="convite-rolar"
      data-modo={modo}
    >
      {modo === 'cheio' && 'Role para conhecer a arquitetura'}
      {modo === 'compacto' && 'Role para ver a arquitetura'}
      <svg
        className="text-pessego-300 transition-colors group-data-[claro=sim]:text-pessego-700 motion-safe:animate-bounce"
        width={tamanhoSeta}
        height={tamanhoSeta}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </a>
  );
}

function Resumo({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="border-t border-white/20 pt-2.5">
      <div className="text-[14px] font-semibold text-creme-50">{titulo}</div>
      <div className="mt-0.5 text-[12.5px] leading-snug text-cacau-300">{texto}</div>
    </div>
  );
}
