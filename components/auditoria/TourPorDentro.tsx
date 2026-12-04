'use client';

// Tour guiado da seção 2 ("Por dentro, ao vivo"), apresentado pela Lina.
//
// Na primeira vez que a pessoa chega à seção, a tela escurece e borra em volta de uma área só (o
// celular, o raio-x, a lista de falhas…), e a Lina explica para que serve, um passo de cada vez.
// Dá para pular a qualquer momento e rever depois pelo botão "Como usar" da barra da seção.
// O tour não muda nada na página: só cobre a tela enquanto está aberto.
//
// O "buraco" do foco são quatro painéis com desfoque em volta da área (o desfoque não deixa abrir um
// buraco num painel só). Uma camada transparente por cima da área impede cliques durante o tour.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Lina, type PoseLina } from '@/components/Lina';

type Passo = {
  /** Áreas em foco (data-tour); várias viram um retângulo só. Sem alvo: a tela toda escura. */
  alvos: string[];
  pose: PoseLina;
  titulo: string;
  texto: React.ReactNode;
};

const PASSOS: Passo[] = [
  {
    alvos: [],
    pose: 'ola',
    titulo: 'Oi, eu sou a Lina!',
    texto: (
      <>
        Esta é a área de <b>testes ao vivo</b>: aqui você usa o app de verdade, tenta quebrar e vê por dentro como a Glina reage. Te mostro cada parte em
        menos de um minuto.
      </>
    ),
  },
  {
    alvos: ['celular'],
    pose: 'explicando',
    titulo: 'O celular',
    texto: (
      <>
        Este é o <b>app de verdade</b>, rodando num celular. Toque nele como no seu: crie o acesso (dá para usar um e-mail de teste), invista com Pix e
        receba as cotas. Nada aqui é vídeo.
      </>
    ),
  },
  {
    alvos: ['diagrama'],
    pose: 'explicando',
    titulo: 'O raio-x, em tempo real',
    texto: (
      <>
        Cada toque no celular e cada decisão do servidor acendem aqui, <b>na hora</b>. As peças em <b className="text-[#5E8DB3]">azul</b> são a
        blockchain, o registro público onde as cotas ficam. Verde é ok, laranja é uma defesa agindo, vermelho é erro. Em cima, troque entre{' '}
        <b>Mapa</b> e <b>Sequência</b>.
      </>
    ),
  },
  {
    alvos: ['falhas'],
    pose: 'prancheta',
    titulo: 'Tente quebrar',
    texto: (
      <>
        Toque numa falha para abrir e depois em <b>▶ Simular falha ao vivo</b>: o celular compra sozinho e a falha acontece de verdade no servidor, só
        nesta sessão. Prefere fazer você? Ligue a chave e compre pelo celular.
      </>
    ),
  },
  {
    alvos: ['nivel-dificil'],
    pose: 'alerta',
    titulo: 'Nível difícil',
    texto: (
      <>
        <b>Perdi o celular</b> abre um ensaio com <b>dois aparelhos</b>, o perdido e o novo, para ver a conta voltar sem perder as cotas. O que não dá
        para provocar daqui vira uma animação, sempre avisada como animação.
      </>
    ),
  },
  {
    alvos: ['passos', 'registro'],
    pose: 'pensando',
    titulo: 'O que o servidor gravou',
    texto: (
      <>
        O <b>cronômetro</b> mede do Pix às cotas (a meta é 60 segundos). Ao lado, o <b>registro passo a passo</b>: tudo o que o servidor gravou nesta
        sessão, com links para conferir na rede pública.
      </>
    ),
  },
  {
    alvos: ['barra'],
    pose: 'explicando',
    titulo: 'Os controles',
    texto: (
      <>
        <b>Reiniciar simulação</b> começa tudo do zero. <b>Ver dados crus</b> abre o registro direto do servidor. <b>Tela cheia</b> dá mais espaço ao
        celular e ao raio-x.
      </>
    ),
  },
  {
    alvos: [],
    pose: 'comemorando',
    titulo: 'Agora é com você!',
    texto: (
      <>
        Comece pela <b>Jornada normal</b> ou escolha uma falha. Para rever este tour, toque em <b>? Como usar</b>, na barra da seção.
      </>
    ),
  },
];

const CHAVE_VISTO = 'glina-tour-por-dentro-v1';
const FOLGA = 10; // espaço entre a área e a borda do foco
const MARGEM = 16;

type Caixa = { x: number; y: number; w: number; h: number };

/** Já viu (ou pulou) o tour neste navegador? */
function jaViu() {
  try {
    return localStorage.getItem(CHAVE_VISTO) === '1';
  } catch {
    return true;
  }
}

export function TourPorDentro({ secao, aberto, aoAbrir, aoFechar }: { secao: React.RefObject<HTMLElement | null>; aberto: boolean; aoAbrir: () => void; aoFechar: () => void }) {
  const [i, setI] = useState(0);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [tela, setTela] = useState({ l: 1280, a: 800 });
  const [alturaCartao, setAlturaCartao] = useState(260);
  const cartao = useRef<HTMLDivElement>(null);
  const proximo = useRef<HTMLButtonElement>(null);
  const passo = PASSOS[i];

  // Abre sozinho na primeira vez que a seção aparece. Em testes automatizados (navegador
  // controlado), só com ?tour=1, para não cobrir a página dos outros testes.
  useEffect(() => {
    const el = secao.current;
    if (!el) return;
    const forcar = new URLSearchParams(location.search).get('tour') === '1';
    if (!forcar && (jaViu() || navigator.webdriver)) return;
    const obs = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          obs.disconnect();
          aoAbrir();
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [secao, aoAbrir]);

  const fechar = useCallback(() => {
    try {
      localStorage.setItem(CHAVE_VISTO, '1');
    } catch {
      /* navegação privada */
    }
    setI(0);
    aoFechar();
  }, [aoFechar]);

  // Aberto: trava a rolagem da página (o tour rola sozinho até cada área) e ouve o teclado.
  useEffect(() => {
    if (!aberto) return;
    document.documentElement.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
      if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, PASSOS.length - 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.documentElement.style.overflow = '';
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto, fechar]);

  // A cada passo: rola até a área (ou até o começo da seção) e põe o foco no botão de seguir.
  useEffect(() => {
    if (!aberto) return;
    const alvos = PASSOS[i].alvos.map((a) => secao.current?.querySelector<HTMLElement>(`[data-tour="${a}"]`)).filter(Boolean) as HTMLElement[];
    if (alvos[0]) alvos[0].scrollIntoView({ block: alvos[0].offsetHeight > window.innerHeight * 0.7 ? 'start' : 'center', behavior: 'smooth' });
    else secao.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    proximo.current?.focus({ preventScroll: true });
  }, [aberto, i, secao]);

  // Acompanha a área em foco (rolagem suave, mudanças de layout, janela redimensionada).
  useEffect(() => {
    if (!aberto) return;
    let quadro = 0;
    const medir = () => {
      setTela((t) => (t.l === window.innerWidth && t.a === window.innerHeight ? t : { l: window.innerWidth, a: window.innerHeight }));
      const rets = PASSOS[i].alvos
        .map((a) => secao.current?.querySelector(`[data-tour="${a}"]`)?.getBoundingClientRect())
        .filter((r): r is DOMRect => !!r && r.width > 0);
      if (!rets.length) setCaixa((c) => (c ? null : c));
      else {
        const x = Math.min(...rets.map((r) => r.left)) - FOLGA;
        const y = Math.min(...rets.map((r) => r.top)) - FOLGA;
        const w = Math.max(...rets.map((r) => r.right)) + FOLGA - x;
        const h = Math.max(...rets.map((r) => r.bottom)) + FOLGA - y;
        const n = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
        setCaixa((c) => (c && c.x === n.x && c.y === n.y && c.w === n.w && c.h === n.h ? c : n));
      }
      quadro = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(quadro);
  }, [aberto, i, secao]);

  useLayoutEffect(() => {
    if (cartao.current) setAlturaCartao(cartao.current.offsetHeight);
  }, [i, aberto, tela.l]);

  if (!aberto) return null;

  const larguraCartao = Math.min(400, tela.l - 2 * MARGEM);
  const pos = posicionar(caixa, tela, larguraCartao, alturaCartao);
  const ultimo = i === PASSOS.length - 1;
  // Recorte visível (o foco pode passar da tela numa área muito alta).
  const f = caixa && {
    x: Math.max(0, caixa.x),
    y: Math.max(0, caixa.y),
    r: Math.min(tela.l, caixa.x + caixa.w),
    b: Math.min(tela.a, caixa.y + caixa.h),
  };
  const painel = 'fixed bg-[#0b0a09]/[0.78] backdrop-blur-[5px] transition-all duration-500 ease-out motion-reduce:transition-none';

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="tour-titulo" data-testid="tour-por-dentro">
      {f ? (
        <>
          <div className={painel} style={{ left: 0, top: 0, width: '100%', height: f.y }} />
          <div className={painel} style={{ left: 0, top: f.b, width: '100%', height: Math.max(0, tela.a - f.b) }} />
          <div className={painel} style={{ left: 0, top: f.y, width: f.x, height: Math.max(0, f.b - f.y) }} />
          <div className={painel} style={{ left: f.r, top: f.y, width: Math.max(0, tela.l - f.r), height: Math.max(0, f.b - f.y) }} />
          {/* Contorno do foco + camada que segura os cliques na área durante o tour. */}
          <div
            className="tour-foco fixed rounded-[14px] ring-2 ring-pessego-400 transition-all duration-500 ease-out motion-reduce:transition-none"
            style={{ left: f.x, top: f.y, width: f.r - f.x, height: f.b - f.y }}
            aria-hidden
          />
        </>
      ) : (
        <div className={`${painel} inset-0`} />
      )}

      <div
        ref={cartao}
        key={i}
        className="surgir fixed flex items-end gap-3 transition-[left,top] duration-500 ease-out motion-reduce:transition-none"
        style={{ left: pos.left, top: pos.top, width: larguraCartao }}
      >
        <Lina pose={passo.pose} tamanho={tela.l < 640 ? 96 : 132} className="tour-lina shrink-0 drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]" />
        <div className="relative min-w-0 flex-1 rounded-[20px] bg-creme-100 p-4 text-tinta shadow-[0_24px_60px_-18px_rgba(0,0,0,0.7)]" aria-live="polite">
          {/* Rabicho do balão, apontando para a Lina. */}
          <svg className="absolute -left-[9px] bottom-6" width="12" height="20" viewBox="0 0 12 20" aria-hidden>
            <path d="M12 0 Q6 12 0 18 Q8 16 12 12 Z" fill="#F4F2ED" />
          </svg>
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="tour-titulo" className="font-display text-[17px] font-semibold leading-tight">
              {passo.titulo}
            </h3>
            <span className="shrink-0 text-[12px] tabular-nums text-tinta-suave" data-testid="tour-contador">
              {i + 1} de {PASSOS.length}
            </span>
          </div>
          <p className="mt-1.5 text-[14.5px] leading-snug">{passo.texto}</p>
          <div className="mt-3 flex items-center gap-1.5" aria-hidden>
            {PASSOS.map((_, k) => (
              <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-5 bg-pessego-500' : 'w-1.5 bg-cacau-300'}`} />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            {ultimo ? (
              <span />
            ) : (
              <button type="button" onClick={fechar} className="py-2 text-[13.5px] text-tinta-suave underline underline-offset-4 hover:text-tinta" data-testid="tour-pular">
                Pular tutorial
              </button>
            )}
            <span className="flex gap-2">
              {i > 0 && (
                <button type="button" onClick={() => setI(i - 1)} className="rounded-full px-3.5 py-2 text-[14px] font-medium ring-1 ring-tinta/30 hover:bg-black/5" data-testid="tour-voltar">
                  Voltar
                </button>
              )}
              <button
                ref={proximo}
                type="button"
                onClick={() => (ultimo ? fechar() : setI(i + 1))}
                className="rounded-full bg-cacau-900 px-4 py-2 text-[14px] font-semibold text-creme-100 hover:bg-tinta"
                data-testid="tour-proximo"
              >
                {ultimo ? 'Começar a testar' : i === 0 ? 'Vamos lá' : 'Próximo'}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Onde o cartão da Lina fica: ao lado da área em foco, se couber; senão embaixo, em cima ou no canto. */
function posicionar(c: Caixa | null, tela: { l: number; a: number }, w: number, h: number) {
  const limitarX = (x: number) => Math.min(Math.max(MARGEM, x), tela.l - w - MARGEM);
  const limitarY = (y: number) => Math.min(Math.max(MARGEM + 52, y), tela.a - h - MARGEM);
  if (!c) return { left: (tela.l - w) / 2, top: Math.max(MARGEM, (tela.a - h) / 2) };
  const meioY = limitarY(c.y + Math.min(c.h, tela.a) / 2 - h / 2);
  if (c.x + c.w + MARGEM + w <= tela.l - MARGEM) return { left: c.x + c.w + MARGEM, top: meioY };
  if (c.x - MARGEM - w >= MARGEM) return { left: c.x - MARGEM - w, top: meioY };
  if (c.y + c.h + MARGEM + h <= tela.a - MARGEM) return { left: limitarX(c.x + c.w / 2 - w / 2), top: c.y + c.h + MARGEM };
  if (c.y - MARGEM - h >= MARGEM + 52) return { left: limitarX(c.x + c.w / 2 - w / 2), top: c.y - MARGEM - h };
  // Área grande demais: o cartão fica por cima dela, no canto de baixo.
  return { left: limitarX(c.x + c.w - w - MARGEM), top: tela.a - h - MARGEM };
}
