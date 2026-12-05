'use client';

// Seção "Testado com pessoas": as gravações do estudo como evidência, mostradas aos poucos.
//
// 1. Placar: o tempo de cada compra contra a meta de 60 s, em barras. Tocar numa barra abre o vídeo.
// 2. Sala de vídeo: as pessoas à esquerda, o vídeo numa moldura de iPhone no meio e, à direita, a
//    legenda do momento atual (fala ou ação) com uma régua de capítulos. A lista completa dos
//    momentos e os detalhes da compra só abrem quando a pessoa pede.
// 3. O que os vídeos mostram: títulos fechados; abrir um mostra o texto e leva ao trecho que o prova.
//
// Dados em data/estudo.json. Nada aqui é inventado: o tempo é o do recibo que aparece no vídeo, as
// falas foram transcritas do áudio original (os vídeos publicados estão sem som) e o que não dá para
// ler no vídeo fica null. Sem participantes, a seção some.

import { useEffect, useRef, useState } from 'react';
import estudo from '@/data/estudo.json';
import { CabecalhoSecao } from './pecas';
import { virgula } from './useAoVivo';

type Evento = { t: number; texto?: string; fala?: string; prova?: string };
type Video = { tipo: 'tela' | 'maos'; rotulo: string; src: string; poster?: string; eventos?: Evento[] };
type Compra = { tipo: 'primeira' | 'seguinte' | 'retomada'; valor: number; cotas: number; tempoSegundos: number | null; codigoPedido?: string; nota?: string };
type Participante = {
  codigo: string;
  celular?: string;
  data?: string;
  resumo?: string;
  perfil?: string;
  idade?: number;
  semAjuda?: boolean | null;
  compras: Compra[];
  videos: Video[];
};
type Momento = { codigo: string; video?: number; t: number };
type Insight = { titulo: string; texto: string; mudanca?: string; quem?: string[]; momentos?: Momento[] };

const DADOS = estudo as unknown as { sobre?: string; participantes: Participante[]; insights?: Insight[] };
const PARTICIPANTES = (DADOS.participantes ?? []).filter((p) => Array.isArray(p.compras) && Array.isArray(p.videos));
const INSIGHTS = DADOS.insights ?? [];
const META_SEGUNDOS = 60;

/** Sem participantes, a seção e o item "Pessoas" da navegação somem. */
export const TEM_ESTUDO = PARTICIPANTES.length > 0;

const NOME_COMPRA: Record<Compra['tipo'], string> = {
  primeira: 'Primeira compra',
  seguinte: 'Compra seguinte',
  retomada: 'Pix pendente, pago depois',
};

function mediana(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR')}`;
const cotas = (c: number) => c.toFixed(2).replace('.', ',');
const relogio = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Os números do topo, calculados só a partir do JSON. Exportado para o painel "Pedido × entregue". */
export function numerosDoEstudo() {
  const compras = PARTICIPANTES.flatMap((p) => p.compras);
  const primeiras = compras.filter((c) => c.tipo === 'primeira');
  const temposPrimeira = primeiras.map((c) => c.tempoSegundos).filter((t): t is number => t != null);
  const temposSeguinte = compras.filter((c) => c.tipo === 'seguinte').map((c) => c.tempoSegundos).filter((t): t is number => t != null);
  return {
    pessoas: PARTICIPANTES.length,
    chegaramAoRecibo: PARTICIPANTES.filter((p) => p.compras.length > 0).length,
    medianaPrimeira: mediana(temposPrimeira),
    medidasPrimeira: temposPrimeira.length,
    primeiras: primeiras.length,
    medianaSeguinte: mediana(temposSeguinte),
  };
}

/** true quando o elemento entra na tela (uma vez). */
function useApareceu<T extends Element>() {
  const ref = useRef<T>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setVisto(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, visto] as const;
}

export function SecaoPessoas() {
  const [i, setI] = useState(0);
  const [v, setV] = useState(0);
  const [agora, setAgora] = useState(0);
  const [duracao, setDuracao] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [verCompra, setVerCompra] = useState(false);
  const [comoGravamos, setComoGravamos] = useState(false);
  const [aberto, setAberto] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const salaRef = useRef<HTMLDivElement>(null);
  const saltoPendente = useRef<number | null>(null);

  if (!TEM_ESTUDO) return null;
  const n = numerosDoEstudo();
  const p = PARTICIPANTES[i];
  const video = p.videos[v] ?? p.videos[0];
  const eventos = video.eventos ?? [];
  // O momento "atual" é o último evento que já passou no vídeo.
  const atual = eventos.reduce((acc, e, k) => (e.t <= agora + 0.25 ? k : acc), -1);
  const evAtual = atual >= 0 ? eventos[atual] : null;
  const fim = duracao || (eventos.length ? eventos[eventos.length - 1].t + 8 : 1);

  function irPara(t: number) {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = t;
    setAgora(t);
    void el.play().catch(() => {});
  }

  /** Abre uma pessoa (e um ângulo). Com `t`, o vídeo vai até aquele momento e toca. */
  function abrir(k: number, vid = 0, t?: number, rolar = false) {
    const mesmoVideo = k === i && vid === v;
    if (!mesmoVideo) {
      setI(k);
      setV(vid);
      setAgora(0);
      setDuracao(0);
      setTocando(false);
      setVerTodos(false);
      if (k !== i) setVerCompra(false);
    }
    if (t != null) {
      if (mesmoVideo) irPara(t);
      else {
        saltoPendente.current = t;
        setAgora(t);
      }
    }
    if (rolar) salaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <section id="pessoas" className="pt-16" data-testid="estudo">
      <CabecalhoSecao numero="03" rotulo="Testado com pessoas" titulo={<>Gente de verdade, no próprio iPhone, até o recibo.</>}>
        <p>Assista a cada compra do começo ao recibo. Toque numa barra, numa pessoa ou num aprendizado para ir direto ao trecho do vídeo.</p>
        <button
          type="button"
          onClick={() => setComoGravamos((x) => !x)}
          aria-expanded={comoGravamos}
          className="mt-2 inline-flex items-center gap-1.5 text-[13.5px] text-pessego-300 hover:text-creme-50"
        >
          <Seta aberta={comoGravamos} />
          Como gravamos
        </button>
        {comoGravamos && <p className="surgir mt-2 max-w-[720px] border-l-2 border-white/15 pl-3 text-[14px]">{DADOS.sobre}</p>}
      </CabecalhoSecao>

      {/* 1. Placar */}
      <div className="grid gap-3 lg:grid-cols-[1fr_260px]" data-testid="estudo-numeros">
        <Placar selecionado={p.codigo} aoEscolher={(k) => abrir(k, 0, undefined, true)} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <Numero valor={`${n.chegaramAoRecibo}/${n.pessoas}`} rotulo="chegaram ao recibo com as cotas" destaque />
          <Numero valor={n.medianaSeguinte != null ? `${virgula(n.medianaSeguinte)} s` : '—'} rotulo="na compra seguinte, com o acesso já criado" />
        </div>
      </div>

      {/* 2. Sala de vídeo */}
      <div ref={salaRef} className="cartao-palco mt-6 grid gap-6 p-4 sm:p-6 lg:grid-cols-[200px_auto_1fr]">
        {/* Pessoas */}
        <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0" role="tablist" aria-label="Participantes">
          {PARTICIPANTES.map((q, k) => {
            // O tempo que representa a pessoa é o da compra medida no vídeo (a retomada conta desde antes da gravação).
            const tempo = q.compras.filter((c) => c.tipo !== 'retomada').map((c) => c.tempoSegundos).find((t) => t != null);
            const sel = k === i;
            return (
              <button
                key={q.codigo}
                type="button"
                role="tab"
                aria-selected={sel}
                onClick={() => abrir(k)}
                data-testid={`participante-${q.codigo}`}
                className={`flex min-w-[190px] items-center gap-3 p-2 text-left ring-1 transition-all lg:min-w-0 ${
                  sel ? 'bg-pessego-500/15 ring-pessego-400' : 'opacity-75 ring-white/10 hover:opacity-100 hover:ring-white/25'
                }`}
              >
                {q.videos[0]?.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={q.videos[0].poster} alt="" className="h-[58px] w-[32px] shrink-0 rounded-[6px] object-cover ring-1 ring-white/15" />
                ) : (
                  <span className="h-[58px] w-[32px] shrink-0 rounded-[6px] bg-white/5" />
                )}
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[15px] font-semibold text-creme-50">{q.codigo}</span>
                    <span className="font-numero text-[12.5px] text-cacau-300">{tempo != null ? `${virgula(tempo)} s` : '—'}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-cacau-300">{q.resumo}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Vídeo */}
        <div className="flex flex-col items-center gap-3">
          {p.videos.length > 1 && (
            <div className="flex flex-wrap justify-center gap-1" role="tablist" aria-label="Ângulo do vídeo">
              {p.videos.map((w, k) => (
                <button
                  key={w.src}
                  type="button"
                  role="tab"
                  aria-selected={k === v}
                  onClick={() => abrir(i, k)}
                  className={`rounded-full px-3 py-1 text-[12.5px] ring-1 transition-colors ${
                    k === v ? 'bg-creme-50 text-cacau-900 ring-creme-50' : 'text-cacau-300 ring-white/15 hover:text-creme-50'
                  }`}
                >
                  {w.rotulo}
                </button>
              ))}
            </div>
          )}
          <div className="relative w-[min(270px,72vw)] rounded-[42px] bg-[#0d0c0a] p-[9px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7),0_0_0_1px_rgba(244,242,237,0.12)]">
            <div className="relative overflow-hidden rounded-[33px] bg-black" style={{ aspectRatio: '9 / 19.2' }}>
              <video
                key={video.src}
                ref={videoRef}
                src={video.src}
                poster={video.poster}
                controls
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  setDuracao(el.duration || 0);
                  if (saltoPendente.current != null) {
                    el.currentTime = saltoPendente.current;
                    saltoPendente.current = null;
                    void el.play().catch(() => {});
                  }
                }}
                onTimeUpdate={(e) => setAgora(e.currentTarget.currentTime)}
                onPlay={() => setTocando(true)}
                onPause={() => setTocando(false)}
                className="absolute inset-0 h-full w-full object-contain"
                data-testid="estudo-video"
              />
            </div>
          </div>
          <p className="text-center text-[12px] text-cacau-500">
            {video.tipo === 'tela' ? 'Gravação da tela do iPhone, sem som.' : 'Filmado por cima do ombro, sem som.'}
          </p>
        </div>

        {/* Legenda ao vivo, capítulos e detalhes */}
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[26px] font-medium leading-none text-creme-50">{p.codigo}</h3>
            <span className="text-[12.5px] text-cacau-500">{[p.data, p.celular].filter(Boolean).join(' · ')}</span>
          </div>

          {/* Compras em uma linha cada; detalhes sob demanda */}
          <ul className="mt-3 flex flex-wrap gap-2">
            {p.compras.map((c, k) => (
              <li key={k} className="flex items-center gap-2 bg-white/5 px-2.5 py-1.5 text-[13px]">
                <span className="text-creme-100">{NOME_COMPRA[c.tipo]}</span>
                <span className="text-cacau-500">·</span>
                <span className="text-cacau-300">{reais(c.valor)}</span>
                <span
                  className={`px-1.5 font-numero text-[12.5px] ${
                    c.tempoSegundos == null ? 'text-cacau-300' : c.tempoSegundos <= META_SEGUNDOS ? 'bg-[#7FA37A]/20 text-[#A9C6A1]' : 'bg-[#C9A06A]/20 text-[#D9B07A]'
                  }`}
                >
                  {c.tempoSegundos != null ? `${virgula(c.tempoSegundos)} s` : 'tempo não legível'}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setVerCompra((x) => !x)}
            aria-expanded={verCompra}
            className="mt-2 inline-flex items-center gap-1.5 self-start text-[13px] text-cacau-300 hover:text-creme-50"
          >
            <Seta aberta={verCompra} />
            Detalhes da compra
          </button>
          {verCompra && (
            <dl className="surgir mt-2 space-y-1.5 border-l-2 border-white/15 pl-3 text-[13.5px]">
              {p.compras.map((c, k) => (
                <div key={k}>
                  <dt className="text-creme-100">{NOME_COMPRA[c.tipo]}</dt>
                  <dd className="text-cacau-300">
                    {reais(c.valor)} → {cotas(c.cotas)} cotas{c.codigoPedido ? ` · ${c.codigoPedido}` : ''}
                    {c.nota && <span className="block text-cacau-500">{c.nota}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {/* Agora no vídeo */}
          <div className="mt-5 flex-1">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-cacau-300">
              <span className={`h-2 w-2 rounded-full ${tocando ? 'pulso bg-pessego-400' : 'bg-cacau-500'}`} />
              Agora no vídeo
            </div>
            <div className="mt-2 min-h-[132px] bg-black/25 p-4" aria-live="polite" data-testid="estudo-legenda">
              {eventos.length === 0 ? (
                <p className="text-[15px] text-cacau-300">Este ângulo mostra as mãos durante a mesma compra. Os momentos estão no vídeo da tela.</p>
              ) : evAtual ? (
                <div key={`${video.src}-${atual}`} className="surgir">
                  <div className="font-numero text-[12.5px] text-pessego-300">{relogio(evAtual.t)}</div>
                  {evAtual.fala ? (
                    <blockquote className="mt-1 font-display text-[21px] leading-snug text-creme-50">“{evAtual.fala}”</blockquote>
                  ) : (
                    <p className="mt-1 text-[18px] leading-snug text-creme-100">{evAtual.texto}</p>
                  )}
                  {evAtual.prova && (
                    <p className="mt-3 inline-flex items-center gap-1.5 bg-[#7FA37A]/15 px-2 py-1 text-[13px] text-[#A9C6A1]">✓ {evAtual.prova}</p>
                  )}
                </div>
              ) : (
                <div>
                  <p className="text-[15px] text-cacau-300">Toque em ▶ no vídeo ou num ponto da régua abaixo.</p>
                  <button
                    type="button"
                    onClick={() => irPara(eventos[0].t)}
                    className="mt-3 inline-flex items-center gap-2 bg-pessego-500 px-3 py-1.5 text-[14px] font-medium text-cacau-900 hover:bg-pessego-400"
                  >
                    ▶ Começar do primeiro momento
                  </button>
                </div>
              )}
            </div>

            {eventos.length > 0 && (
              <>
                {/* Régua de capítulos */}
                <div className="mt-4 flex items-center gap-2">
                  <BotaoPasso rotulo="Momento anterior" desativado={atual <= 0} onClick={() => irPara(eventos[Math.max(0, atual - 1)].t)}>
                    ‹
                  </BotaoPasso>
                  <div className="relative h-8 flex-1" data-testid="estudo-regua">
                    <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-white/10" />
                    <div className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 bg-pessego-400 transition-[width] duration-200" style={{ width: `${Math.min(100, (agora / fim) * 100)}%` }} />
                    {eventos.map((e, k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => irPara(e.t)}
                        title={`${relogio(e.t)} · ${e.fala ?? e.texto ?? ''}`}
                        aria-label={`Ir para ${relogio(e.t)}`}
                        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-cacau-900 transition-transform hover:scale-150 ${
                          k === atual ? 'h-3.5 w-3.5 bg-pessego-300' : k < atual ? 'h-2.5 w-2.5 bg-pessego-400' : e.prova ? 'h-2.5 w-2.5 bg-[#A9C6A1]' : 'h-2.5 w-2.5 bg-cacau-300'
                        }`}
                        style={{ left: `${Math.min(98, Math.max(2, (e.t / fim) * 100))}%` }}
                      />
                    ))}
                  </div>
                  <BotaoPasso rotulo="Próximo momento" desativado={atual >= eventos.length - 1} onClick={() => irPara(eventos[Math.min(eventos.length - 1, atual + 1)].t)}>
                    ›
                  </BotaoPasso>
                </div>
                <p className="mt-1 flex items-center gap-3 text-[11.5px] text-cacau-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#A9C6A1]" /> evidência
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-cacau-300" /> ação
                  </span>
                  <span className="ml-auto font-numero">
                    {Math.max(0, atual + 1)}/{eventos.length}
                  </span>
                </p>

                <button
                  type="button"
                  onClick={() => setVerTodos((x) => !x)}
                  aria-expanded={verTodos}
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-cacau-300 hover:text-creme-50"
                  data-testid="estudo-ver-todos"
                >
                  <Seta aberta={verTodos} />
                  Ver todos os momentos
                  <span className="font-numero text-cacau-500">{eventos.length}</span>
                </button>
                {verTodos && (
                  <ol className="surgir mt-2 max-h-[320px] space-y-0.5 overflow-y-auto pr-1" data-testid="estudo-eventos">
                    {eventos.map((e, k) => (
                      <li key={k}>
                        <button
                          type="button"
                          onClick={() => irPara(e.t)}
                          className={`grid w-full grid-cols-[42px_1fr] gap-2 px-2 py-1.5 text-left transition-colors ${k === atual ? 'bg-white/10' : 'hover:bg-white/5'}`}
                        >
                          <span className={`font-numero text-[12.5px] ${k === atual ? 'text-pessego-300' : 'text-cacau-500'}`}>{relogio(e.t)}</span>
                          <span className="text-[14px] leading-snug">
                            {e.fala ? <span className="text-creme-50">“{e.fala}”</span> : <span className="text-creme-200">{e.texto}</span>}
                            {e.prova && <span className="mt-0.5 block text-[12.5px] text-[#A9C6A1]">✓ {e.prova}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                {eventos.some((e) => e.fala) && <p className="mt-2 text-[11.5px] text-cacau-500">Falas transcritas do áudio original da gravação.</p>}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. O que os vídeos mostram */}
      {INSIGHTS.length > 0 && (
        <>
          <h3 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">O que os vídeos mostram</h3>
          <p className="mt-1 text-[14px] text-cacau-500">Abra um aprendizado para ver a prova no vídeo.</p>
          <div className="mt-3 grid items-start gap-2 md:grid-cols-2 xl:grid-cols-3" data-testid="estudo-aprendizados">
            {INSIGHTS.map((ins, k) => {
              const ab = aberto === k;
              return (
                <article key={k} className={`cartao-palco transition-colors ${ab ? 'ring-1 ring-pessego-400/60' : ''}`}>
                  <button
                    type="button"
                    onClick={() => setAberto(ab ? null : k)}
                    aria-expanded={ab}
                    className="flex w-full items-start gap-3 p-4 text-left hover:bg-white/[0.03]"
                  >
                    <span className="font-numero text-[13px] text-pessego-400">0{k + 1}</span>
                    <span className="flex-1 text-[16px] font-semibold leading-snug text-creme-50">{ins.titulo}</span>
                    <span className="mt-0.5 text-cacau-300">
                      <Seta aberta={ab} />
                    </span>
                  </button>
                  {ab && (
                    <div className="surgir px-4 pb-4">
                      <p className="text-[14px] leading-snug text-cacau-300">{ins.texto}</p>
                      {ins.mudanca && (
                        <p className="mt-3 border-l-2 border-[#7FA37A] pl-3 text-[13.5px] text-[#A9C6A1]">
                          <b>Mudamos:</b> {ins.mudanca}
                        </p>
                      )}
                      {(ins.momentos?.length ?? 0) > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {ins.momentos!.map((m, j) => {
                            const kp = PARTICIPANTES.findIndex((q) => q.codigo === m.codigo);
                            if (kp < 0) return null;
                            return (
                              <button
                                key={j}
                                type="button"
                                onClick={() => abrir(kp, m.video ?? 0, m.t, true)}
                                className="inline-flex items-center gap-1.5 bg-pessego-500/15 px-2.5 py-1 text-[13px] text-creme-100 ring-1 ring-pessego-400/40 hover:bg-pessego-500/25"
                              >
                                ▶ <span className="font-semibold">{m.codigo}</span>
                                <span className="font-numero text-pessego-300/80">{relogio(m.t)}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** Tempo de cada compra medida, em barras, contra a meta de 60 s. Tocar numa barra abre a pessoa. */
function Placar({ selecionado, aoEscolher }: { selecionado: string; aoEscolher: (k: number) => void }) {
  const [ref, visto] = useApareceu<HTMLDivElement>();
  const linhas = PARTICIPANTES.flatMap((p, k) => p.compras.filter((c) => c.tipo !== 'retomada').map((c) => ({ p, k, c })));
  const maximo = Math.max(90, ...linhas.map((l) => l.c.tempoSegundos ?? 0)) * 1.08;
  const pos = (t: number) => `${(t / maximo) * 100}%`;

  return (
    <div ref={ref} className="cartao-palco p-5" data-testid="estudo-placar">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">Tempo até o recibo</h3>
        <span className="text-[12px] text-cacau-500">medido pelo próprio app</span>
      </div>
      <div className="relative mt-5 space-y-2">
        {/* Linha da meta, sobre a coluna das barras */}
        <span className="pointer-events-none absolute -bottom-1 -top-4 left-[132px] right-0" aria-hidden>
          <span className="absolute inset-y-0 border-l border-dashed border-creme-50/50" style={{ left: pos(META_SEGUNDOS) }} />
          <span className="absolute -top-1.5 -translate-x-1/2 bg-cacau-900 px-1 text-[11px] text-creme-200" style={{ left: pos(META_SEGUNDOS) }}>
            meta 60 s
          </span>
        </span>
        {linhas.map(({ p, k, c }, j) => {
          const t = c.tempoSegundos;
          const sel = p.codigo === selecionado;
          const cor = t == null ? '' : t <= META_SEGUNDOS ? 'bg-[#7FA37A]' : 'bg-[#C9A06A]';
          const atraso = { transitionDelay: `${j * 120}ms` };
          return (
            <button
              key={`${p.codigo}-${j}`}
              type="button"
              onClick={() => aoEscolher(k)}
              aria-label={`Abrir o vídeo de ${p.codigo}`}
              data-testid={`placar-${p.codigo}`}
              className="group grid w-full grid-cols-[120px_1fr] items-center gap-3 text-left"
            >
              <span className={`text-[13px] leading-tight ${sel ? 'text-creme-50' : 'text-cacau-300 group-hover:text-creme-50'}`}>
                <b className="font-semibold">{p.codigo}</b>
                <span className="block text-[11.5px] text-cacau-500">{NOME_COMPRA[c.tipo]}</span>
              </span>
              <span className="relative block h-7 bg-white/[0.03]">
                {t != null ? (
                  <span
                    className={`absolute inset-y-1 left-0 ${cor} ${sel ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'} transition-[width,opacity] duration-[900ms] ease-out`}
                    style={{ width: visto ? pos(t) : '0%', ...atraso }}
                  />
                ) : (
                  <span className="absolute inset-y-1 left-0 border border-dashed border-white/25 transition-[width] duration-[900ms]" style={{ width: visto ? '45%' : '0%', ...atraso }} />
                )}
                <span
                  className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 font-numero text-[13px] text-creme-50 transition-[left] duration-[900ms] ease-out"
                  style={{ left: visto ? (t != null ? pos(t) : '45%') : '0%', ...atraso }}
                >
                  {t != null ? `${virgula(t)} s` : <span className="text-cacau-300">não legível</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-[12.5px] leading-snug text-cacau-500">Na primeira compra, o tempo a mais foi lendo custos e o texto da autorização, sem travar.</p>
    </div>
  );
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className={`cartao-palco flex flex-col justify-center p-5 ${destaque ? 'ring-1 ring-[#7FA37A]/40' : ''}`}>
      <div className={`l-numero text-[40px] leading-none ${destaque ? 'text-[#A9C6A1]' : 'text-creme-50'}`}>{valor}</div>
      <div className="mt-2 text-[13px] leading-snug text-cacau-300">{rotulo}</div>
    </div>
  );
}

function BotaoPasso({ rotulo, desativado, onClick, children }: { rotulo: string; desativado: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desativado}
      aria-label={rotulo}
      title={rotulo}
      className="grid h-8 w-8 shrink-0 place-items-center text-[20px] leading-none text-creme-100 ring-1 ring-white/15 transition-colors hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function Seta({ aberta }: { aberta: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className={`transition-transform duration-200 ${aberta ? 'rotate-90' : ''}`}>
      <path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
