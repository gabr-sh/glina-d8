'use client';

// Faixa "Como usar esta página", entre a seção 01 e o Por dentro. Cinco slides curtos que ensinam a ler
// o que vem abaixo: o diagrama é o sistema ao vivo (não uma animação), como ler o registro, como usar o
// "Tente quebrar" e onde conferir sozinho. O slide do diagrama usa o próprio componente do raio-x (com
// uma compra de exemplo); os outros são miniaturas fiéis das peças do palco, com números que apontam o
// que cada parte faz.
// Avanço só manual: quem avalia lê no próprio ritmo. Com "reduzir movimento", as ilustrações ficam paradas.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { COR, type Passo } from './arquitetura';
import { Diagrama } from './Diagrama';

const ANIMACOES = `
@keyframes cu-pulso{0%,100%{opacity:.35}50%{opacity:.95}}
@keyframes cu-linha{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.cu-anima,.cu-anima *{animation:none !important}}
`;

const MONO = 'font-mono';

type Slide = { etiqueta: string; titulo: ReactNode; texto: string; arte: ReactNode; rotulo: string };

const SLIDES: Slide[] = [
  {
    etiqueta: 'Guia rápido do simulador',
    titulo: 'Aprenda a usar o simulador em um minuto.',
    texto:
      'Logo abaixo, o app roda num celular e, ao lado, o sistema inteiro aparece trabalhando ao vivo. Nos próximos quatro slides: como acompanhar uma compra, ler o registro e provocar falhas para ver o sistema se defender.',
    arte: <ArteDoisLados />,
    rotulo: 'Um celular na frente; atrás dele, as peças do sistema ligadas por linhas',
  },
  {
    etiqueta: 'Ao vivo, não é animação',
    titulo: (
      <>
        O diagrama é o sistema
        <br />
        funcionando agora.
      </>
    ),
    texto:
      'Cada peça acende quando o servidor registra um evento da sua sessão: o Pix chegou, o aviso do banco foi conferido, a cota foi gravada no registro público. Não há roteiro pronto. Se algo falhar de verdade, o diagrama mostra a falha.',
    arte: <ArteDiagrama />,
    rotulo: 'Miniatura do raio-x ao vivo, com as peças acendendo e a legenda de cores',
  },
  {
    etiqueta: 'O registro passo a passo',
    titulo: (
      <>
        Cada linha é um fato,
        <br />
        com hora marcada.
      </>
    ),
    texto:
      'Ao lado do diagrama, o registro conta a mesma história em texto. O mais recente fica no topo; role para baixo para voltar no tempo. A cor da linha é a mesma da peça no diagrama, e o link leva ao registro público.',
    arte: <ArteRegistro />,
    rotulo: 'Miniatura do registro passo a passo, com marcações numeradas',
  },
  {
    etiqueta: 'Simule uma falha',
    titulo: (
      <>
        Escolha uma falha
        <br />e solte no sistema.
      </>
    ),
    texto:
      'Na lista ao lado do celular, toque numa falha. Em Simular falha ao vivo, o celular compra sozinho e a falha acontece de verdade no servidor, só na sua sessão. Prefere tocar você mesmo? Ligue a chave e faça a compra.',
    arte: <ArteFalhas />,
    rotulo: 'Miniatura da lista de falhas com uma falha aberta, o botão de simular e a chave',
  },
  {
    etiqueta: 'A prova',
    titulo: (
      <>
        Não acredite na gente.
        <br />
        Confira.
      </>
    ),
    texto:
      'Cada cota tem um comprovante público que qualquer pessoa abre, e os dados crus da sua sessão estão a um clique, direto do servidor. Tudo o que a página mostra sai dali.',
    arte: <ArteProva />,
    rotulo: 'Recibo com comprovante público, linhas do registro e o botão de dados crus',
  },
];

/** Clique com o mouse não deixa o contorno de foco nos botões (pelo teclado ele continua). */
const semFocoNoClique = (e: { preventDefault: () => void }) => e.preventDefault();

// As ilustrações são desenhadas num quadro fixo de 460 × 540 e ampliadas por inteiro para caber no
// espaço da tela (largura da coluna e altura da janela): texto e desenho crescem juntos, sem quebrar.
const ARTE = { l: 460, a: 540 };

function useEscalaDaArte() {
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setEscala(Math.min(r.width / ARTE.l, r.height / ARTE.a, 1.8));
    };
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return { caixa, escala };
}

export function SecaoComoUsar() {
  const [i, setI] = useState(0);
  const { caixa, escala } = useEscalaDaArte();
  const s = SLIDES[i];
  const ultimo = i === SLIDES.length - 1;
  const seta = (
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pessego-500">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4F2ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </span>
  );

  return (
    // Faixa clara de ponta a ponta, como no site da Glina: quebra o escuro entre a seção 01 e o Por dentro.
    <section
      id="como-usar"
      aria-label="Como usar esta página"
      className="cu-anima relative ml-[calc(50%-50vw)] flex min-h-[calc(100dvh-var(--altura-nav,56px))] w-screen scroll-mt-14 items-center bg-creme-100 text-tinta"
      style={{ '--cu-alto': `${Math.round(ARTE.a * escala)}px` } as CSSProperties}
      data-testid="como-usar"
    >
      <style>{ANIMACOES}</style>
      {/* Ocupa a tela inteira: um slide por vez, letras grandes, ilustração na altura da janela.
          Na tela larga, a coluna do texto tem a altura do cartão da direita: o contador fica alinhado
          ao topo do cartão e os botões ao pé dele, no mesmo lugar em todos os slides (o texto, que
          muda de tamanho, centraliza no meio). Assim nada pula ao avançar. */}
      <div className="mx-auto grid w-full max-w-[1680px] items-center gap-12 px-6 pb-24 pt-14 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20 lg:pb-28 xl:px-16">
        <div className="flex max-w-[760px] flex-col gap-7 lg:min-h-[var(--cu-alto)]">
          <div className="flex items-center gap-5">
            <span className="font-numero text-[16px] font-medium tracking-[1px] text-tinta-suave">
              0{i + 1} / 0{SLIDES.length}
            </span>
            <div className="grid max-w-[320px] flex-1 grid-cols-5 gap-2">
              {SLIDES.map((_, k) => (
                <button key={k} type="button" onClick={() => setI(k)} aria-label={`Ir para o slide ${k + 1}`} aria-current={k === i} className="flex h-[22px] items-center">
                  <span className={`block h-1 w-full transition-colors ${k <= i ? 'bg-tinta' : 'bg-cacau-300'}`} />
                </button>
              ))}
            </div>
            <a href="#emulador" className="ml-auto py-2.5 text-[17px] text-pessego-700 hover:text-tinta">
              Pular e testar
            </a>
          </div>

          <div key={i} className="flex flex-col justify-center gap-6 lg:flex-1" aria-live="polite">
            <span className="font-serifa text-[16px] uppercase tracking-[3px] text-pessego-700">{s.etiqueta}</span>
            <h2 className="text-[clamp(40px,4.1vw,72px)] font-normal leading-[1.06] tracking-[-0.03em]">{s.titulo}</h2>
            <p className="text-[clamp(18px,1.4vw,23px)] leading-[1.6] text-tinta-suave">{s.texto}</p>
          </div>

          {/* Espaço do "voltar" reservado mesmo no primeiro slide: o "Próximo" não muda de lugar. */}
          <div className="mt-2 flex items-center gap-4">
            {i === 0 ? (
              <span className="h-14 w-14 shrink-0" aria-hidden />
            ) : (
              <button
                type="button"
                onClick={() => setI(i - 1)}
                onMouseDown={semFocoNoClique}
                aria-label="Slide anterior"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-cacau-300 text-tinta hover:bg-black/5"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
              </button>
            )}
            {ultimo ? (
              <a href="#emulador" className="flex h-14 items-center gap-3 rounded-full bg-tinta pl-7 pr-2 text-[18px] font-medium text-creme-100 hover:text-creme-50">
                Começar pelo teste
                {seta}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setI(i + 1)}
                onMouseDown={semFocoNoClique}
                className="flex h-14 items-center gap-3 rounded-full bg-tinta pl-7 pr-2 text-[18px] font-medium text-creme-100"
                data-testid="como-usar-proximo"
              >
                Próximo
                {seta}
              </button>
            )}
          </div>
        </div>

        <div ref={caixa} className="flex h-[min(78dvh,900px)] min-h-[380px] w-full items-center justify-center lg:justify-end">
          <div
            role="img"
            aria-label={s.rotulo}
            className="relative shrink-0 overflow-hidden rounded-[22px] bg-cacau-900 text-creme-100"
            style={{ width: ARTE.l * escala, height: ARTE.a * escala }}
          >
            <div className="absolute left-0 top-0 flex items-center justify-center" style={{ width: ARTE.l, height: ARTE.a, transform: `scale(${escala})`, transformOrigin: '0 0' }}>
              {s.arte}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Peças das ilustrações ---------- */

function Num({ n }: { n: number }) {
  return (
    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pessego-500 font-numero text-[12px] font-medium text-creme-50" aria-hidden>
      {n}
    </span>
  );
}

function Nota({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[13px] leading-[1.45] text-cacau-300">
      <Num n={n} />
      <span>{children}</span>
    </div>
  );
}

function Cor({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-[9px] w-[9px]" style={{ background: cor }} />
      {texto}
    </span>
  );
}

function ArteDoisLados() {
  const pecas: [number, number, string, string?][] = [
    [80, 120, 'banco'],
    [230, 90, 'servidor'],
    [380, 130, 'webhook'],
    [350, 320, 'registro', '#8FB8D9'],
    [320, 460, 'recibo'],
  ];
  return (
    <svg viewBox="0 0 460 540" className="h-full w-full" aria-hidden>
      <path
        d="M80 120 L230 90 L380 130 M80 120 L120 300 M380 130 L350 320 M230 90 L230 200 M120 300 L350 320 M120 300 L150 450 M350 320 L320 460"
        stroke="#C9A48A"
        strokeWidth="1"
        fill="none"
        opacity="0.45"
        strokeDasharray="3 5"
      />
      {pecas.map(([x, y, t, cor], k) => (
        <g key={t}>
          <rect x={x - 28} y={y - 16} width="56" height="32" rx="4" fill="#2C2924" stroke={cor ?? '#C9A48A'} strokeWidth="1.2" style={{ animation: `cu-pulso 3s ease-in-out ${k * 0.6}s infinite` }} />
          <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fill={cor ?? '#C9A48A'}>
            {t}
          </text>
        </g>
      ))}
      <rect x="150" y="170" width="150" height="300" rx="26" fill="#0d0c0a" stroke="#EAE6DC" strokeOpacity="0.35" />
      <rect x="158" y="178" width="134" height="284" rx="20" fill="#F4F2ED" />
      <rect x="203" y="186" width="44" height="10" rx="5" fill="#0d0c0a" />
      <text x="225" y="300" textAnchor="middle" fontSize="30" fontWeight="500" fill="#241F1B">
        +18,41
      </text>
      <text x="225" y="320" textAnchor="middle" fontSize="10" fill="#5E5750">
        cotas na sua conta
      </text>
      <rect x="172" y="410" width="106" height="30" rx="15" fill="#241F1B" />
      <text x="225" y="429" textAnchor="middle" fontSize="10" fill="#F4F2ED">
        Ver recibo
      </text>
      <text x="225" y="510" textAnchor="middle" className="font-serifa" fontSize="11" letterSpacing="2" fill="#8F8578">
        O QUE O CLIENTE VÊ · O QUE TRABALHA POR TRÁS
      </text>
    </svg>
  );
}

// Uma compra de exemplo, nos mesmos passos que o servidor registra (os títulos são os do registro real).
// Alimenta o PRÓPRIO componente do raio-x: as peças do slide são as mesmas do Por dentro.
const COMPRA_DE_EXEMPLO: Omit<Passo, 'id'>[] = [
  { no: 'celular', tom: 'info', titulo: 'App aberto' },
  { no: 'servidor', de: 'celular', tom: 'alerta', carga: '✉ e-mail de teste', titulo: 'Acesso por e-mail (teste)' },
  { no: 'servidor', de: 'celular', tom: 'info', carga: 'R$ 1.000', titulo: 'Pedido criado' },
  { no: 'banco', de: 'servidor', tom: 'info', carga: 'Pix R$ 1.000', titulo: 'Banco recebeu o Pix' },
  { no: 'webhook', de: 'banco', tom: 'ok', carga: '↯ HMAC ok', titulo: 'Webhook autêntico recebido' },
  { no: 'servidor', de: 'webhook', tom: 'ok', carga: 'pago ✓', titulo: 'Pix confirmado pelo webhook' },
  { no: 'patrocinio', de: 'servidor', tom: 'info', carga: 'emitir 1×', titulo: 'Emissão reivindicada (só uma vez)' },
  { no: 'blockchain', de: 'patrocinio', tom: 'cadeia', carga: 'tx 0x50…', titulo: 'Gravando na blockchain' },
  { no: 'recibo', de: 'blockchain', tom: 'ok', carga: '18,41 cotas', titulo: 'Cotas na carteira · recibo pronto' },
  { no: 'celular', de: 'recibo', tom: 'ok', titulo: 'Recibo na tela' },
];

function ArteDiagrama() {
  // As peças acendem uma a uma, como numa compra de verdade; no fim, uma pausa e a compra recomeça.
  const [{ rodada, quantos }, setVez] = useState({ rodada: 0, quantos: 1 });
  useEffect(() => {
    const t = setInterval(
      () => setVez((v) => (v.quantos < COMPRA_DE_EXEMPLO.length + 3 ? { ...v, quantos: v.quantos + 1 } : { rodada: v.rodada + 1, quantos: 1 })),
      1300,
    );
    return () => clearInterval(t);
  }, []);
  const passos = COMPRA_DE_EXEMPLO.slice(0, quantos).map((p, k) => ({ ...p, id: `ex-${rodada}-${k}` }));
  return (
    <div className="flex w-[94%] flex-col gap-4">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[1.6px] text-cacau-500">
        <span>Raio-x · sessão CG3ZHB</span>
        <span className="flex items-center gap-2.5 text-[10.5px] normal-case tracking-normal text-cacau-300">
          <Cor cor={COR.ok} texto="ok" />
          <Cor cor={COR.alerta} texto="defesa" />
          <Cor cor={COR.erro} texto="erro" />
          <Cor cor={COR.cadeia} texto="blockchain" />
        </span>
      </div>
      <Diagrama key={rodada} passos={passos} rotulo="Exemplo do raio-x: as mesmas peças do Por dentro" acesso="email" />
      <div className="flex flex-col gap-2.5 px-1">
        <Nota n={1}>Cada peça acende quando o servidor grava o evento correspondente da sua sessão.</Nota>
        <Nota n={2}>A cor conta o que houve: ok, defesa, erro ou gravado na blockchain.</Nota>
      </div>
    </div>
  );
}

function Linha({ cor, icone, titulo, detalhe, hora, link, destaque }: { cor: string; icone: string; titulo: string; detalhe: string; hora: string; link?: boolean; destaque?: boolean }) {
  return (
    <div className={`flex flex-col gap-0.5 border-l-2 px-2.5 py-[7px] ${destaque ? 'bg-white/[0.06]' : 'bg-black/20'}`} style={{ borderColor: cor }}>
      <div className="flex justify-between gap-2">
        <span className="text-[12.5px] font-semibold" style={{ color: cor }}>
          {icone} {titulo}
        </span>
        <span className={`${MONO} text-[10.5px] text-cacau-500`}>{hora}</span>
      </div>
      <span className={`${MONO} text-[11px] text-cacau-300`}>{detalhe}</span>
      {link && <span className={`${MONO} text-[11px] text-[#8FB8D9] underline`}>conferir no explorador público ↗</span>}
    </div>
  );
}

function ArteRegistro() {
  return (
    <div className="grid w-[86%] grid-cols-[minmax(0,1fr)_24px] items-center gap-x-2.5 gap-y-2">
      <span className="text-[11px] uppercase tracking-[1.6px] text-cacau-500">Registro passo a passo</span>
      <span />
      <Linha cor="#A9C6A1" icone="✓" titulo="Cotas na carteira · recibo pronto" detalhe="EMITINDO → CONCLUÍDO" hora="01:29:30" link destaque />
      <Num n={1} />
      <Linha cor="#D9B07A" icone="!" titulo="Entrega repetida · bloqueada" detalhe="o mesmo Pix, de novo: nada emitido" hora="01:29:29" />
      <Num n={3} />
      <Linha cor="#8FB8D9" icone="⛓" titulo="Gravado no registro público" detalhe="bloco novo na rede de teste" hora="01:29:29" />
      <Num n={2} />
      <Linha cor="#A9C6A1" icone="✓" titulo="Webhook confirma" detalhe="assinatura do banco conferida" hora="01:29:28" />
      <span />
      <div className="col-span-2 mt-2 flex flex-col gap-2">
        <Nota n={1}>O mais recente fica no topo. Role para baixo para ver o que veio antes.</Nota>
        <Nota n={2}>A hora é a do servidor, no momento em que o fato aconteceu.</Nota>
        <Nota n={3}>Laranja é uma defesa: o sistema percebeu o problema e não deixou passar.</Nota>
      </div>
    </div>
  );
}

function ItemFalha({ titulo, selo, cor }: { titulo: string; selo: string; cor: string }) {
  return (
    <div className="flex items-center justify-between border border-white/[0.12] px-3 py-[9px]">
      <span className="text-[13px] font-semibold text-creme-100">{titulo}</span>
      <span className="text-[11px]" style={{ color: cor }}>
        {selo}
      </span>
    </div>
  );
}

function ArteFalhas() {
  return (
    <div className="flex w-[82%] flex-col gap-1.5">
      <span className="mb-1 text-[11px] uppercase tracking-[1.6px] text-cacau-500">Simule uma falha</span>
      <ItemFalha titulo="Jornada normal" selo="● sem falha" cor="#A9C6A1" />
      <div className="flex flex-col gap-2.5 border border-pessego-300 bg-pessego-300/[0.08] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Num n={1} />
            <span className="text-[13px] font-semibold text-creme-100">Webhook repetido</span>
          </span>
          <span className="text-[11px] text-[#A9C6A1]">● ao vivo</span>
        </div>
        <span className="text-[12.5px] leading-[1.45] text-cacau-300">E se o banco avisar o mesmo pagamento duas vezes, ao mesmo tempo?</span>
        <div className="flex items-center gap-2">
          <Num n={2} />
          <span className="flex h-[38px] flex-1 items-center justify-center bg-pessego-500 text-[13px] font-semibold text-tinta">▶ Simular falha ao vivo</span>
        </div>
        <div className="flex items-center gap-2">
          <Num n={3} />
          <span className="relative h-[18px] w-[34px] shrink-0 rounded-full bg-[#5E5750]">
            <span className="absolute left-[2px] top-[2px] h-[14px] w-[14px] rounded-full bg-cacau-300" />
          </span>
          <span className="text-[12.5px] text-cacau-300">Ligar a falha e fazer eu mesmo</span>
        </div>
      </div>
      <ItemFalha titulo="Rede indisponível" selo="● ao vivo" cor="#A9C6A1" />
      <ItemFalha titulo="Perdi o celular" selo="○ explicação e teste" cor="#8F8578" />
      <div className="mt-2.5 flex flex-col gap-1.5">
        <Nota n={1}>Toque numa falha para abrir.</Nota>
        <Nota n={2}>O celular compra sozinho, num ritmo que dá para acompanhar.</Nota>
        <Nota n={3}>Ou ligue a falha e faça a compra você mesmo.</Nota>
      </div>
    </div>
  );
}

function ArteProva() {
  const linhas: [string, string, string, string][] = [
    ['#A9C6A1', '✓ Cotas na carteira', '01:29:30', '0s'],
    ['#8FB8D9', '⛓ Gravado no registro', '01:29:29', '.25s'],
    ['#D9B07A', '! Aviso repetido · barrado', '01:29:29', '.5s'],
  ];
  return (
    <div className="flex w-[78%] flex-col gap-3.5">
      <div className="flex flex-col gap-2.5 rounded-xl bg-creme-100 px-[22px] py-5 text-tinta">
        <span className="font-serifa text-[12px] uppercase tracking-[2.2px] text-pessego-700">Recibo</span>
        <div className="flex justify-between border-b border-[#E2DDD3] pb-2 text-[14px]">
          <span className="text-tinta-suave">Valor pago</span>
          <span>R$ 1.000,00</span>
        </div>
        <div className="flex justify-between border-b border-[#E2DDD3] pb-2 text-[14px]">
          <span className="text-tinta-suave">Cotas recebidas</span>
          <span>18,41</span>
        </div>
        <div className="flex justify-between text-[14px]">
          <span className="text-tinta-suave">Comprovante</span>
          <span className="text-pessego-700 underline">público ↗</span>
        </div>
      </div>
      <div className={`flex flex-col gap-1.5 ${MONO} text-[12px]`}>
        {linhas.map(([cor, t, h, atraso]) => (
          <div key={t} className="flex justify-between border-l-2 bg-black/20 px-2.5 py-1.5" style={{ borderColor: cor, color: cor, animation: `cu-linha .5s ease-out ${atraso} both` }}>
            <span>{t}</span>
            <span className="text-cacau-500">{h}</span>
          </div>
        ))}
      </div>
      <span className={`self-start border border-white/25 px-2.5 py-1.5 ${MONO} text-[12px] text-cacau-300`}>{'{ } Ver dados crus ↗'}</span>
    </div>
  );
}
