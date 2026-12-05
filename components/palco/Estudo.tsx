'use client';

// "Testado com pessoas": cada participante do estudo com o vídeo da jornada (tela do celular +
// mãos), o perfil, o resultado e as respostas às três perguntas do protocolo. O cartão liga o vídeo
// ao recibo daquela compra: o avaliador vê a pessoa comprar e confere que a compra existe.
// Os dados vêm de data/estudo.json; sem participantes, a seção não aparece.

import { useState } from 'react';
import Link from 'next/link';
import estudo from '@/data/estudo.json';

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

// O estudo publicado usa o formato novo (compras + vídeos), mostrado na página de auditoria
// (components/auditoria/SecaoPessoas.tsx). Este painel antigo só mostra o formato antigo.
const PARTICIPANTES = (estudo as unknown as { participantes: Participante[] }).participantes.filter((p) => typeof p.idade === 'number');

/** Aceita links do YouTube (watch, youtu.be, shorts) e devolve o endereço de incorporação. */
function incorporar(url?: string) {
  if (!url) return null;
  const id = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)?.[1];
  return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}

const virgula = (n: number) => n.toFixed(1).replace('.', ',');

export function Estudo() {
  const [i, setI] = useState(0);
  if (PARTICIPANTES.length === 0) return null;

  const tempos = PARTICIPANTES.map((p) => p.tempoSegundos).filter((t): t is number => t != null).sort((a, b) => a - b);
  const mediana = tempos.length ? (tempos.length % 2 ? tempos[(tempos.length - 1) / 2] : (tempos[tempos.length / 2 - 1] + tempos[tempos.length / 2]) / 2) : null;
  const semAjuda = PARTICIPANTES.filter((p) => p.semAjuda).length;
  const ate60 = tempos.filter((t) => t <= 60).length;
  const p = PARTICIPANTES[i];
  const video = incorporar(p.video);

  return (
    <section className="mt-12" data-testid="estudo">
      <p className="l-editorial text-pessego-400">Testado com pessoas</p>
      <h2 className="mt-1 font-display text-[28px] font-medium tracking-[-0.02em] text-creme-50">Gente da persona, fazendo sozinha</h2>
      <p className="mt-2 max-w-[720px] text-[15px] leading-relaxed text-cacau-300">
        Cada pessoa recebeu só a frase “Você tem R$ 1.000 para investir no exterior por este app. Pode começar.”, sem ajuda. Os vídeos mostram a tela do
        celular e as mãos; o cronômetro é o do próprio app. Trechos de espera aparecem acelerados e marcados.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Resumo rotulo="Pessoas" valor={PARTICIPANTES.length} />
        <Resumo rotulo="Tempo mediano" valor={mediana != null ? `${virgula(mediana)} s` : '—'} />
        <Resumo rotulo="Terminaram sem ajuda" valor={`${semAjuda} de ${PARTICIPANTES.length}`} />
        <Resumo rotulo="Dentro de 60 s" valor={`${ate60} de ${tempos.length}`} />
      </div>

      <div className="cartao-palco mt-4 grid gap-6 p-5 md:grid-cols-[minmax(0,320px)_1fr]">
        <div className="mx-auto w-full max-w-[320px]">
          {video ? (
            <iframe
              key={video}
              src={video}
              title={`Jornada de ${p.nome ?? p.codigo}`}
              className="aspect-[9/16] w-full bg-black"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          ) : (
            <div className="flex aspect-[9/16] w-full items-center justify-center bg-black/30 text-[13px] text-cacau-300">Vídeo em breve</div>
          )}
        </div>
        <div className="flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[22px] font-medium text-creme-50">
              {p.nome ?? p.codigo}, {p.idade} anos
            </h3>
            {p.rodada != null && <span className="text-[13px] text-cacau-300">Rodada {p.rodada}</span>}
          </div>
          <p className="mt-1 text-[14px] text-cacau-300">
            {p.celular} · {p.perfil}
            {p.intimidadeComBanco != null && ` · intimidade com app de banco: ${p.intimidadeComBanco} de 5`}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Resumo rotulo="Tempo da compra" valor={p.tempoSegundos != null ? `${virgula(p.tempoSegundos)} s` : '—'} destaque={p.tempoSegundos != null && p.tempoSegundos <= 60} />
            <Resumo rotulo="Sem ajuda" valor={p.semAjuda ? 'sim' : 'não'} destaque={p.semAjuda} />
          </div>
          {p.travou && (
            <p className="mt-3 border-l-2 border-[#D9B07A]/60 pl-3 text-[14px] text-[#D9B07A]">
              Travou: {p.travou}
              {p.mudanca && <span className="block text-cacau-300">O que mudamos depois: {p.mudanca}</span>}
            </p>
          )}

          {p.respostas && (
            <dl className="mt-4 space-y-2 text-[14.5px]">
              <Resposta pergunta="O que você tem agora?" resposta={p.respostas.oQueTemAgora} />
              <Resposta pergunta="Quem pode mexer nas suas cotas?" resposta={p.respostas.quemPodeMexer} />
              <Resposta pergunta="Teve alguma palavra que você não entendeu?" resposta={p.respostas.palavraQueNaoEntendeu} />
            </dl>
          )}

          {p.pedido && (
            <Link href={`/recibo/${p.pedido}`} target="_blank" className="mt-4 text-[14px] text-pessego-300 underline">
              Ver o recibo desta compra{p.codigoPedido ? ` (${p.codigoPedido})` : ''} ↗
            </Link>
          )}

          <div className="mt-auto flex items-center justify-between gap-3 pt-5">
            <button
              onClick={() => setI((i - 1 + PARTICIPANTES.length) % PARTICIPANTES.length)}
              className="px-3 py-2 text-[14px] text-creme-100 ring-1 ring-white/15 hover:bg-white/5"
              aria-label="Pessoa anterior"
            >
              ← Anterior
            </button>
            <span className="font-mono text-[13px] text-cacau-300">
              {i + 1} / {PARTICIPANTES.length}
            </span>
            <button
              onClick={() => setI((i + 1) % PARTICIPANTES.length)}
              className="px-3 py-2 text-[14px] text-creme-100 ring-1 ring-white/15 hover:bg-white/5"
              aria-label="Próxima pessoa"
            >
              Próxima →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Resumo({ rotulo, valor, destaque }: { rotulo: string; valor: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={`cartao-palco p-4 ${destaque ? 'ring-1 ring-[#7FA37A]/30' : ''}`}>
      <div className={`l-numero text-[30px] ${destaque ? 'text-[#A9C6A1]' : 'text-creme-50'}`}>{valor}</div>
      <div className="text-[13px] text-cacau-300">{rotulo}</div>
    </div>
  );
}

function Resposta({ pergunta, resposta }: { pergunta: string; resposta?: string }) {
  if (!resposta) return null;
  return (
    <div>
      <dt className="text-[12.5px] uppercase tracking-wide text-cacau-500">{pergunta}</dt>
      <dd className="text-creme-100">“{resposta}”</dd>
    </div>
  );
}
