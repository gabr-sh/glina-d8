'use client';

// Seção 2 · os dois testes do nível difícil em destaque, na barra de controles, logo acima do raio-x.
// Antes ficavam no fim da lista de falhas, abaixo da dobra: quem avaliava podia passar sem ver.
// Compacto de propósito: uma faixa com os dois botões; "Como funciona" abre um painel com a pergunta,
// o resultado e os detalhes técnicos. Os textos vêm de falhas.ts (os mesmos do raio-x e dos testes).
// Cada botão faz o que o item da lista fazia: o ensaio com dois aparelhos (Perdi o celular), a
// simulação ao vivo (Liquidação atômica) ou, quando esta publicação não consegue provocar, a animação
// do roteiro no diagrama. O contador "testados" é só desta visita.

import { useEffect, useRef, useState } from 'react';
import { destacar, rolarAte } from '@/components/estilos/destaque';
import { FALHAS, type Falha } from './falhas';
import { aoVivo, type EstadoPiloto } from './PainelFalhas';
import type { AoVivo } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';
const DIFICEIS = FALHAS.filter((f) => f.grupo === 'Nível difícil');

const TEXTO_ETAPA: Record<EstadoPiloto['etapa'], string> = {
  reiniciando: 'Abrindo uma sessão nova…',
  ligando: 'Ligando a falha no servidor…',
  'aguardando-app': 'Esperando o app abrir no celular…',
  rodando: 'O celular está comprando sozinho. Acompanhe o diagrama.',
  fim: 'Pronto. Confira o diagrama e o registro passo a passo.',
};

type Caps = { liquidacaoAtomica: boolean; recuperacao: boolean } | undefined;

/** Leva a pessoa até o celular e o diagrama, onde a simulação acontece. */
function mostrarPalco() {
  rolarAte(document.querySelector('[data-testid="emulador"]'), 'start');
  window.setTimeout(() => destacar(document.querySelector('.area-diagrama')), 500);
}

export function DesafioNivelDificil({
  vivo,
  piloto,
  animando,
  aoReproduzir,
  aoParar,
  aoAnimar,
  aoAbrirEnsaio,
  aoAbrirEnsaioAnimado,
}: {
  vivo: AoVivo;
  piloto: EstadoPiloto | null;
  animando: Falha | null;
  aoReproduzir: (f: Falha) => void;
  aoParar: () => void;
  aoAnimar: (f: Falha | null) => void;
  aoAbrirEnsaio: () => void;
  /** Perdi o celular onde o ensaio ao vivo não roda: a mesma janela, com as telas animadas. */
  aoAbrirEnsaioAnimado: () => void;
}) {
  const caps = vivo.placar?.capacidades;
  const [testados, setTestados] = useState<string[]>([]);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const marcar = (id: string) => setTestados((t) => (t.includes(id) ? t : [...t, id]));

  // O painel fecha com Esc ou com um clique fora dele.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative" data-testid="desafio-nivel-dificil" data-tour="nivel-dificil">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8FB8D9]">Nível difícil</span>
        {DIFICEIS.map((f) => (
          <BotaoDesafio
            key={f.id}
            f={f}
            caps={caps}
            testado={testados.includes(f.id)}
            piloto={piloto}
            animando={animando}
            aoUsar={() => marcar(f.id)}
            aoReproduzir={aoReproduzir}
            aoParar={aoParar}
            aoAnimar={aoAnimar}
            aoAbrirEnsaio={aoAbrirEnsaio}
            aoAbrirEnsaioAnimado={aoAbrirEnsaioAnimado}
          />
        ))}
        <span className="flex flex-col items-start gap-0.5 px-1">
          <span className="font-numero text-[11px] leading-none text-cacau-300" data-testid="desafio-progresso">
            {`${testados.length} de ${DIFICEIS.length} testados`}
          </span>
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            aria-expanded={aberto}
            className="text-[11.5px] leading-tight text-cacau-500 underline decoration-white/20 underline-offset-[3px] hover:text-creme-50"
          data-testid="desafio-como-funciona"
        >
            {aberto ? 'Como funciona ▴' : 'Como funciona ▾'}
          </button>
        </span>
      </div>

      {/* Painel: abre por cima do raio-x, sem empurrar o layout. */}
      {aberto && (
        <div className="absolute left-0 top-full z-30 mt-1.5 grid w-[min(680px,92vw)] gap-3 bg-[#2b2824] p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] ring-1 ring-[#8FB8D9]/40 sm:grid-cols-2">
          {DIFICEIS.map((f) => (
            <div key={f.id} className="flex flex-col gap-2 text-[12.5px] leading-snug text-cacau-300">
              <h4 className="font-display text-[15px] font-semibold text-creme-50">{f.titulo}</h4>
              <p>{f.pergunta}</p>
              {(f.resultado ?? f.celular?.texto) && (
                <p className="flex gap-1.5 font-semibold text-[#A9C6A1]">
                  <span aria-hidden>→</span>
                  <span>{f.resultado ?? f.celular?.texto}</span>
                </p>
              )}
              <details className="text-[12px]">
                <summary className="cursor-pointer select-none text-cacau-500 hover:text-creme-100">Detalhes técnicos</summary>
                <div className="mt-2 flex flex-col gap-2">
                  <ul className="list-disc space-y-1 pl-4">
                    {f.resolucao.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-cacau-500">Código:</p>
                  <ul className="flex flex-col gap-0.5">
                    {f.onde.split(' · ').map((arq) => (
                      <li key={arq}>
                        <a href={`${REPO}/blob/main/${arq}`} target="_blank" rel="noreferrer" translate="no" className="break-all font-mono text-[11px] text-pessego-300 underline-offset-2 hover:underline">
                          ↗ {arq}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <p className="text-cacau-500">Testes:</p>
                  <ul className="list-disc space-y-1 pl-4">
                    {f.testes.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              </details>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BotaoDesafio({
  f,
  caps,
  testado,
  piloto,
  animando,
  aoUsar,
  aoReproduzir,
  aoParar,
  aoAnimar,
  aoAbrirEnsaio,
  aoAbrirEnsaioAnimado,
}: {
  f: Falha;
  caps: Caps;
  testado: boolean;
  piloto: EstadoPiloto | null;
  animando: Falha | null;
  aoUsar: () => void;
  aoReproduzir: (f: Falha) => void;
  aoParar: () => void;
  aoAnimar: (f: Falha | null) => void;
  aoAbrirEnsaio: () => void;
  aoAbrirEnsaioAnimado: () => void;
}) {
  const ensaio = !!f.ensaio;
  const podeAoVivo = ensaio ? !!caps?.recuperacao : aoVivo(f, caps);
  const deste = !!piloto && piloto.falha?.id === f.id;
  const rodandoAqui = deste && piloto!.etapa !== 'fim';
  const tocando = animando?.id === f.id;
  const ativo = rodandoAqui || tocando;

  function agir() {
    if (rodandoAqui) return aoParar();
    // Perdi o celular abre sempre a janela dos dois celulares: ao vivo onde dá; senão, animada.
    // "?nivel=animacao" força a animada (para conferir localmente como fica em produção).
    if (ensaio) {
      aoUsar();
      const forcar = new URLSearchParams(window.location.search).get('nivel') === 'animacao';
      return podeAoVivo && !forcar ? aoAbrirEnsaio() : aoAbrirEnsaioAnimado();
    }
    if (!podeAoVivo) {
      aoAnimar(tocando ? null : f);
      if (!tocando) {
        aoUsar();
        mostrarPalco();
      }
      return;
    }
    aoUsar();
    if (ensaio) return aoAbrirEnsaio();
    aoReproduzir(f);
    mostrarPalco();
  }

  // Andamento da simulação: lido pelo leitor de tela (o celular e o diagrama já mostram na tela).
  const estado = deste && piloto ? (piloto.mensagem ?? TEXTO_ETAPA[piloto.etapa]) : null;
  const rotulo = rodandoAqui ? '■ Parar' : tocando ? '■ Parar a animação' : `▶ Simular ${f.titulo.toLowerCase()}`;

  return (
    <span className="flex" data-testid={`desafio-${f.id}`}>
      <button
        type="button"
        onClick={agir}
        // Antes do placar chegar não dá para saber se roda ao vivo ou como animação.
        disabled={!caps}
        onMouseDown={(e) => e.preventDefault()}
        title={f.pergunta}
        className={`min-h-[34px] px-3 text-[13.5px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-50 ${
          ativo ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-[#8FB8D9] text-tinta hover:bg-[#A6C7E2]'
        }`}
        data-testid={ensaio ? 'abrir-ensaio' : podeAoVivo ? 'reproduzir-ao-vivo' : 'ver-animacao'}
      >
        {rotulo}
        {testado && !ativo && <span aria-label="testado"> ✓</span>}
      </button>
      {estado && (
        <span className="sr-only" aria-live="polite" data-testid="piloto-estado">
          {estado}
        </span>
      )}
    </span>
  );
}
