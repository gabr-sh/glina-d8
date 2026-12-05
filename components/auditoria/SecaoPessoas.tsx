'use client';

// Seção "Testado com pessoas": as gravações do estudo como evidência. Cada pessoa tem o vídeo da
// tela do celular (e/ou das mãos) numa moldura de iPhone e, ao lado, a linha do tempo do que ela
// fez e disse; tocar num momento leva o vídeo até ele. Em cima, os números que saem desses vídeos;
// embaixo, o que aprendemos.
//
// Dados em data/estudo.json. Nada aqui é inventado: o tempo é o do recibo que aparece no vídeo, as
// falas foram transcritas do áudio original (os vídeos publicados estão sem som) e o que não dá para
// ler no vídeo fica null e aparece como "não legível". Sem participantes, a seção some.

import { useRef, useState } from 'react';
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
type Insight = { titulo: string; texto: string; mudanca?: string; quem?: string[] };

const DADOS = estudo as unknown as { sobre?: string; participantes: Participante[]; insights?: Insight[] };
const PARTICIPANTES = (DADOS.participantes ?? []).filter((p) => Array.isArray(p.compras) && Array.isArray(p.videos));
const INSIGHTS = DADOS.insights ?? [];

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

export function SecaoPessoas() {
  const [i, setI] = useState(0);
  const [v, setV] = useState(0);
  const [agora, setAgora] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Trocar de pessoa volta para o primeiro vídeo dela.
  function escolher(k: number) {
    setI(k);
    setV(0);
    setAgora(0);
  }

  if (!TEM_ESTUDO) return null;
  const n = numerosDoEstudo();
  const p = PARTICIPANTES[i];
  const video = p.videos[v] ?? p.videos[0];
  const eventos = video.eventos ?? [];
  // O momento "atual" é o último evento que já passou no vídeo.
  const atual = eventos.reduce((acc, e, k) => (e.t <= agora + 0.25 ? k : acc), -1);

  function irPara(t: number) {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = t;
    setAgora(t);
    void el.play().catch(() => {});
  }

  return (
    <section id="pessoas" className="pt-16" data-testid="estudo">
      <CabecalhoSecao numero="03" rotulo="Testado com pessoas" titulo={<>Gente de verdade, no próprio iPhone, até o recibo.</>}>
        {DADOS.sobre}
      </CabecalhoSecao>

      {/* Números do estudo: só o que os vídeos mostram */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="estudo-numeros">
        <Numero valor={`${n.pessoas}`} rotulo="pessoas, cada uma no próprio iPhone" />
        <Numero valor={`${n.chegaramAoRecibo}/${n.pessoas}`} rotulo="chegaram ao recibo com as cotas" />
        <Numero
          valor={n.medianaPrimeira != null ? `${virgula(n.medianaPrimeira)} s` : '—'}
          rotulo="na primeira compra, criando o acesso (mediana)"
          nota={n.medidasPrimeira < n.primeiras ? `${n.medidasPrimeira} de ${n.primeiras} com tempo legível no vídeo` : undefined}
        />
        <Numero valor={n.medianaSeguinte != null ? `${virgula(n.medianaSeguinte)} s` : '—'} rotulo="na compra seguinte, com o acesso já criado" />
      </div>

      {/* Escolha da pessoa */}
      <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Participantes">
        {PARTICIPANTES.map((q, k) => {
          const tempo = q.compras.map((c) => c.tempoSegundos).find((t) => t != null);
          return (
            <button
              key={q.codigo}
              type="button"
              role="tab"
              aria-selected={k === i}
              onClick={() => escolher(k)}
              data-testid={`participante-${q.codigo}`}
              className={`p-3 text-left ring-1 transition-colors ${k === i ? 'bg-pessego-500/20 ring-pessego-400' : 'ring-white/15 hover:bg-white/5'}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold text-creme-50">{q.codigo}</span>
                <span className="font-numero text-[13px] text-cacau-300">{tempo != null ? `${virgula(tempo)} s` : '—'}</span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-cacau-300">{q.resumo}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[auto_1fr]">
        {/* Vídeo na moldura de iPhone */}
        <div className="flex flex-col items-center gap-3">
          {p.videos.length > 1 && (
            <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Ângulo do vídeo">
              {p.videos.map((w, k) => (
                <button
                  key={w.src}
                  type="button"
                  role="tab"
                  aria-selected={k === v}
                  onClick={() => {
                    setV(k);
                    setAgora(0);
                  }}
                  className={`px-2.5 py-1 text-[13px] ring-1 ${k === v ? 'bg-white/10 text-creme-50 ring-white/40' : 'text-cacau-300 ring-white/15 hover:text-creme-50'}`}
                >
                  {w.rotulo}
                </button>
              ))}
            </div>
          )}
          <div className="relative w-[min(300px,80vw)] rounded-[44px] bg-[#0d0c0a] p-[10px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7),0_0_0_1px_rgba(244,242,237,0.12)]">
            <div className="relative overflow-hidden rounded-[34px] bg-black" style={{ aspectRatio: '9 / 19.2' }}>
              <video
                key={video.src}
                ref={videoRef}
                src={video.src}
                poster={video.poster}
                controls
                muted
                playsInline
                preload="metadata"
                onTimeUpdate={(e) => setAgora(e.currentTarget.currentTime)}
                className="absolute inset-0 h-full w-full object-contain"
                data-testid="estudo-video"
              />
            </div>
          </div>
          <p className="max-w-[300px] text-center text-[12px] leading-snug text-cacau-500">
            {video.tipo === 'tela' ? 'Gravação da tela do iPhone, sem som.' : 'Filmado por cima do ombro, sem som.'}
          </p>
        </div>

        {/* Ficha e linha do tempo */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="cartao-palco p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[22px] font-semibold text-creme-50">{p.codigo}</h3>
              <span className="text-[13px] text-cacau-300">
                {[p.data, p.celular].filter(Boolean).join(' · ')}
              </span>
            </div>
            {(p.perfil || p.idade) && (
              <p className="mt-1 text-[14px] text-cacau-300">
                {[p.idade ? `${p.idade} anos` : null, p.perfil].filter(Boolean).join(' · ')}
              </p>
            )}
            <ul className="mt-3 space-y-2">
              {p.compras.map((c, k) => (
                <li key={k} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-[14px]">
                  <span className="text-creme-100">{NOME_COMPRA[c.tipo]}</span>
                  <span className="text-cacau-300">
                    {reais(c.valor)} → {cotas(c.cotas)} cotas
                  </span>
                  <span
                    className={`px-2 py-0.5 font-numero text-[13px] ${
                      c.tempoSegundos == null ? 'bg-white/5 text-cacau-300' : c.tempoSegundos <= 60 ? 'bg-[#7FA37A]/15 text-[#A9C6A1]' : 'bg-[#C9A06A]/15 text-[#D9B07A]'
                    }`}
                  >
                    {c.tempoSegundos != null ? `${virgula(c.tempoSegundos)} s` : 'tempo não legível'}
                  </span>
                  {c.codigoPedido && <span className="font-numero text-[12.5px] text-cacau-500">{c.codigoPedido}</span>}
                  {c.nota && <span className="w-full text-[12.5px] text-cacau-500">{c.nota}</span>}
                </li>
              ))}
            </ul>
          </div>

          <div className="cartao-palco p-5">
            <h4 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">O que aparece no vídeo</h4>
            {eventos.length === 0 ? (
              <p className="mt-2 text-[14px] text-cacau-300">Este ângulo mostra as mãos durante a mesma compra. A linha do tempo está no vídeo da tela.</p>
            ) : (
              <ol className="mt-3 space-y-1" data-testid="estudo-eventos">
                {eventos.map((e, k) => (
                  <li key={k}>
                    <button
                      type="button"
                      onClick={() => irPara(e.t)}
                      className={`grid w-full grid-cols-[48px_1fr] gap-3 px-2 py-1.5 text-left transition-colors ${k === atual ? 'bg-white/10' : 'hover:bg-white/5'}`}
                    >
                      <span className={`font-numero text-[13px] ${k === atual ? 'text-pessego-300' : 'text-cacau-500'}`}>{relogio(e.t)}</span>
                      <span className="text-[14.5px] leading-snug">
                        {e.fala ? <span className="text-creme-50">“{e.fala}”</span> : <span className="text-creme-200">{e.texto}</span>}
                        {e.prova && <span className="mt-0.5 block text-[13px] text-[#A9C6A1]">✓ {e.prova}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {eventos.some((e) => e.fala) && <p className="mt-3 text-[12px] text-cacau-500">Falas transcritas do áudio original da gravação.</p>}
          </div>
        </div>
      </div>

      {/* O que aprendemos */}
      {INSIGHTS.length > 0 && (
        <>
          <h3 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">O que os vídeos mostram</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {INSIGHTS.map((ins, k) => (
              <article key={k} className="cartao-palco flex flex-col p-5">
                <div className="font-numero text-[13px] text-pessego-400">0{k + 1}</div>
                <h4 className="mt-1 text-[17px] font-semibold leading-snug text-creme-50">{ins.titulo}</h4>
                <p className="mt-2 text-[14px] leading-snug text-cacau-300">{ins.texto}</p>
                {ins.mudanca && (
                  <p className="mt-3 border-l-2 border-[#7FA37A] pl-3 text-[13.5px] text-[#A9C6A1]">
                    <b>Mudamos:</b> {ins.mudanca}
                  </p>
                )}
                {ins.quem && ins.quem.length > 0 && (
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                    {ins.quem.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          const k2 = PARTICIPANTES.findIndex((q) => q.codigo === c);
                          if (k2 >= 0) escolher(k2);
                          document.getElementById('pessoas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="px-1.5 py-0.5 text-[12px] text-cacau-300 ring-1 ring-white/15 hover:text-creme-50"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="cartao-palco p-4">
      <div className="l-numero text-[32px] text-creme-50">{valor}</div>
      <div className="text-[13px] text-cacau-300">{rotulo}</div>
      {nota && <div className="mt-1 text-[11.5px] text-cacau-500">{nota}</div>}
    </div>
  );
}
