'use client';

// Seção 4 · gente de verdade. Em cima, os aprendizados do estudo (o que observamos e o que
// mudamos por causa disso). Embaixo, um vídeo por participante com o perfil, o tempo, onde travou
// e as respostas, ligado ao recibo daquela compra.
//
// Dados em data/estudo.json (mesmo formato de data/estudo.exemplo.json), com "insights" opcional.
// Enquanto faltar conteúdo, a seção mostra espaços marcados "a preencher": nada inventado.

import { useState } from 'react';
import Link from 'next/link';
import estudo from '@/data/estudo.json';
import { CabecalhoSecao } from './pecas';
import { virgula } from './useAoVivo';

type Participante = {
  codigo: string;
  nome?: string;
  idade: number;
  celular: string;
  perfil: string;
  intimidadeComBanco?: number;
  rodada?: number;
  tempoSegundos: number | null;
  semAjuda: boolean;
  travou?: string;
  mudanca?: string;
  respostas?: { oQueTemAgora?: string; quemPodeMexer?: string; palavraQueNaoEntendeu?: string };
  video?: string;
  pedido?: string;
  codigoPedido?: string;
};
type Insight = { titulo: string; texto: string; mudanca?: string; quem?: string[] };

const DADOS = estudo as { participantes: Participante[]; insights?: Insight[] };
const PARTICIPANTES = DADOS.participantes;
const INSIGHTS = DADOS.insights ?? [];
const VAGAS = 8;

/** YouTube (watch, youtu.be, shorts) vira endereço de incorporação; .mp4/.webm toca direto. */
function fonteDoVideo(url?: string): { tipo: 'youtube' | 'arquivo'; src: string } | null {
  if (!url) return null;
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { tipo: 'arquivo', src: url };
  const id = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)?.[1];
  return id && !/X{6,}/.test(id) ? { tipo: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0` } : null;
}

function mediana(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

export function SecaoPessoas() {
  const [i, setI] = useState(0);
  const tempos = PARTICIPANTES.map((p) => p.tempoSegundos).filter((t): t is number => t != null);
  const med = mediana(tempos);
  const semAjuda = PARTICIPANTES.filter((p) => p.semAjuda).length;
  const ate60 = tempos.filter((t) => t <= 60).length;
  const p = PARTICIPANTES[i] as Participante | undefined;
  const video = fonteDoVideo(p?.video);

  return (
    <section id="pessoas" className="scroll-mt-20 pt-20" data-testid="estudo">
      <CabecalhoSecao numero="04" rotulo="Testado com pessoas" titulo={<>Gente da persona, fazendo sozinha.</>}>
        Cada pessoa recebeu só a frase “Você tem R$ 1.000 para investir no exterior por este app. Pode começar.”, sem ajuda. Os vídeos mostram a tela do
        celular e as mãos; o cronômetro é o do próprio app.
      </CabecalhoSecao>

      {/* Números do estudo */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Numero rotulo="participantes" valor={PARTICIPANTES.length ? `${PARTICIPANTES.length}` : `0/${VAGAS}`} />
        <Numero rotulo="concluíram sem ajuda" valor={PARTICIPANTES.length ? `${semAjuda}/${PARTICIPANTES.length}` : '—'} />
        <Numero rotulo="tempo mediano" valor={med != null ? `${virgula(med)} s` : '—'} />
        <Numero rotulo="dentro de 60 s" valor={tempos.length ? `${ate60}/${tempos.length}` : '—'} />
      </div>

      {/* Insights */}
      <h3 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">O que aprendemos, e o que mudou</h3>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {(INSIGHTS.length ? INSIGHTS : Array.from({ length: 4 }, () => null)).map((ins, k) =>
          ins ? (
            <article key={k} className="cartao-palco flex flex-col p-5">
              <div className="font-numero text-[13px] text-pessego-400">0{k + 1}</div>
              <h4 className="mt-1 text-[17px] font-semibold leading-snug text-creme-50">{ins.titulo}</h4>
              <p className="mt-2 text-[14px] leading-snug text-cacau-300">{ins.texto}</p>
              {ins.mudanca && (
                <p className="mt-3 border-l-2 border-[#7FA37A] pl-3 text-[13.5px] text-[#A9C6A1]">
                  <b>Mudamos:</b> {ins.mudanca}
                </p>
              )}
              {ins.quem && ins.quem.length > 0 && <p className="mt-auto pt-3 text-[12px] text-cacau-500">observado em {ins.quem.join(', ')}</p>}
            </article>
          ) : (
            <article key={k} className="flex flex-col border border-dashed border-white/20 p-5">
              <div className="font-numero text-[13px] text-cacau-500">0{k + 1}</div>
              <div className="mt-2 h-4 w-3/4 bg-white/10" />
              <div className="mt-3 h-3 w-full bg-white/[0.06]" />
              <div className="mt-1.5 h-3 w-5/6 bg-white/[0.06]" />
              <span className="mt-4 self-start bg-[#D9B07A]/15 px-2 py-0.5 text-[11px] text-[#D9B07A]">a preencher · data/estudo.json → insights</span>
            </article>
          ),
        )}
      </div>

      {/* Vídeos */}
      <h3 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">Cada pessoa, do começo ao recibo</h3>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="cartao-palco overflow-hidden">
          <div className="relative grid aspect-[9/12] place-items-center bg-black/40 sm:aspect-video lg:aspect-[9/12]">
            {video?.tipo === 'youtube' && (
              <iframe key={video.src} src={video.src} title={`Vídeo de ${p?.codigo}`} className="absolute inset-0 h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen />
            )}
            {video?.tipo === 'arquivo' && <video key={video.src} src={video.src} controls playsInline className="absolute inset-0 h-full w-full object-contain" />}
            {!video && (
              <div className="text-center text-cacau-500">
                <div className="text-[44px]">▶</div>
                <div className="text-[14px]">{p ? `Vídeo de ${p.codigo} a publicar` : 'Vídeo do participante'}</div>
                <div className="mt-1 text-[12px]">tela do celular + mãos · cronômetro do app</div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* Ficha */}
          {p ? (
            <div className="cartao-palco p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-[20px] font-semibold text-creme-50">
                  {p.codigo}
                  {p.nome ? ` · ${p.nome}` : ''}, {p.idade} anos
                </h4>
                {p.rodada != null && <span className="text-[13px] text-cacau-300">rodada {p.rodada}</span>}
              </div>
              <p className="mt-1 text-[14px] text-cacau-300">
                {p.perfil} · {p.celular}
                {p.intimidadeComBanco != null && ` · intimidade com app de banco ${p.intimidadeComBanco}/5`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
                <span className={`px-2 py-0.5 ${p.tempoSegundos != null && p.tempoSegundos <= 60 ? 'bg-[#7FA37A]/15 text-[#A9C6A1]' : 'bg-[#C9A06A]/15 text-[#D9B07A]'}`}>
                  {p.tempoSegundos != null ? `${virgula(p.tempoSegundos)} s` : 'não concluiu'}
                </span>
                <span className={`px-2 py-0.5 ${p.semAjuda ? 'bg-[#7FA37A]/15 text-[#A9C6A1]' : 'bg-[#C9A06A]/15 text-[#D9B07A]'}`}>{p.semAjuda ? 'sem ajuda' : 'precisou de ajuda'}</span>
              </div>
              {p.travou && (
                <p className="mt-3 text-[14px] text-creme-200">
                  <b className="text-[#D9B07A]">Travou:</b> {p.travou}
                  {p.mudanca && (
                    <>
                      <br />
                      <b className="text-[#A9C6A1]">Mudamos:</b> {p.mudanca}
                    </>
                  )}
                </p>
              )}
              {p.respostas && (
                <dl className="mt-3 space-y-2 text-[14px]">
                  <Resposta pergunta="O que você tem agora?" resposta={p.respostas.oQueTemAgora} />
                  <Resposta pergunta="Quem pode mexer nisso?" resposta={p.respostas.quemPodeMexer} />
                  <Resposta pergunta="Alguma palavra que não entendeu?" resposta={p.respostas.palavraQueNaoEntendeu} />
                </dl>
              )}
              {p.pedido && (
                <Link href={`/recibo/${p.pedido}`} target="_blank" className="mt-4 inline-block text-[14px] text-pessego-300 underline">
                  Ver o recibo desta compra{p.codigoPedido ? ` (${p.codigoPedido})` : ''} ↗
                </Link>
              )}
            </div>
          ) : (
            <div className="border border-dashed border-white/20 p-5 text-[14px] text-cacau-300">
              <span className="bg-[#D9B07A]/15 px-2 py-0.5 text-[11px] text-[#D9B07A]">a preencher</span>
              <p className="mt-3">
                Aqui entram o perfil, o tempo, se terminou sem ajuda, onde travou, o que mudamos e as três respostas de cada participante, com o link para o
                recibo da compra. Basta preencher <code className="text-pessego-300">data/estudo.json</code>.
              </p>
            </div>
          )}

          {/* Seletor de participantes */}
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: Math.max(VAGAS, PARTICIPANTES.length) }, (_, k) => {
              const q = PARTICIPANTES[k];
              const ativo = q && k === i;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!q}
                  onClick={() => setI(k)}
                  className={`p-2 text-left ring-1 transition-colors ${ativo ? 'bg-pessego-500/20 ring-pessego-400' : q ? 'ring-white/15 hover:bg-white/5' : 'ring-white/10 ring-dashed opacity-50'}`}
                >
                  <div className="text-[13px] font-semibold text-creme-50">{q ? q.codigo : `P${k + 1}`}</div>
                  <div className="text-[11.5px] text-cacau-300">{q ? (q.tempoSegundos != null ? `${virgula(q.tempoSegundos)} s` : 'não concluiu') : 'em breve'}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="cartao-palco p-4">
      <div className="l-numero text-[32px] text-creme-50">{valor}</div>
      <div className="text-[13px] text-cacau-300">{rotulo}</div>
    </div>
  );
}

function Resposta({ pergunta, resposta }: { pergunta: string; resposta?: string }) {
  if (!resposta) return null;
  return (
    <div>
      <dt className="text-[12px] text-cacau-500">{pergunta}</dt>
      <dd className="text-creme-100">“{resposta}”</dd>
    </div>
  );
}
