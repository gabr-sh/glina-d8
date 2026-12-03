'use client';

// Seção 3 · "Tente quebrar". Um card por falha testada. Ao escolher, o palco conta a história da
// falha como um player: cada etapa acende o raio-x (pacotes, impacto onde o problema bate, escudo
// onde o sistema se defende) e ganha uma legenda em português logo abaixo, com a fase da história
// (caminho normal → o problema → a defesa → o resultado). Dá para assistir inteiro ou ir etapa por
// etapa (botões ou setas do teclado). No fim, um resumo em três linhas; código e testes ficam num
// painel recolhido. "Fazer de verdade" liga a mesma falha no celular emulado da seção 2.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lina } from '@/components/Lina';
import { Diagrama } from './Diagrama';
import type { Passo } from './arquitetura';
import { FALHAS, FASE, ROTULO_STATUS, type Falha, type Fase, type PassoRoteiro, type TelaCelular } from './falhas';
import { CabecalhoSecao, Celular } from './pecas';
import type { AoVivo } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';
const RITMO = { normal: 2800, lento: 4800 } as const;
const GRUPOS = ['Pix e webhook', 'Rede', 'Assinatura e acesso', 'Nível difícil'] as const;

export function SecaoFalhas({ vivo }: { vivo: AoVivo }) {
  const [escolhida, setEscolhida] = useState<Falha>(FALHAS[0]);
  /** Quantas etapas já aconteceram (0 = nada ainda; n = terminou). */
  const [indice, setIndice] = useState(0);
  const [rodada, setRodada] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [ritmo, setRitmo] = useState<keyof typeof RITMO>('normal');
  /** Depois de voltar etapas, o diagrama é refeito sem repetir as animações do que já passou. */
  const [voltas, setVoltas] = useState(0);

  const total = escolhida.roteiro.length;
  const terminou = indice >= total;
  const passoMs = RITMO[ritmo];

  // Reprodução: uma etapa a cada `passoMs`; a primeira entra logo.
  useEffect(() => {
    if (!tocando) return;
    if (indice >= total) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fim do roteiro
      setTocando(false);
      return;
    }
    const t = setTimeout(() => setIndice((i) => i + 1), indice === 0 ? 300 : passoMs);
    return () => clearTimeout(t);
  }, [tocando, indice, total, passoMs]);

  const escolher = (f: Falha) => {
    setEscolhida(f);
    setIndice(0);
    setRodada((r) => r + 1);
    setVoltas(0);
    setTocando(true);
  };
  const reproduzir = () => {
    if (terminou) {
      setIndice(0);
      setRodada((r) => r + 1);
      setVoltas(0);
    }
    setTocando(true);
  };
  const proxima = useCallback(() => {
    setTocando(false);
    setIndice((i) => Math.min(total, i + 1));
  }, [total]);
  const anterior = useCallback(() => {
    setTocando(false);
    if (indice === 0) return;
    setVoltas((v) => v + 1);
    setIndice(indice - 1);
  }, [indice]);
  const irParaEtapa = (k: number) => {
    setTocando(false);
    if (k < indice) setVoltas((v) => v + 1);
    setIndice(k);
  };

  async function fazerDeVerdade() {
    await vivo.ligarFalha(escolhida);
    document.getElementById('emulador')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Fase da história vira efeito no diagrama: o problema "bate" na peça; a defesa ergue um escudo.
  const passos: Passo[] = useMemo(
    () =>
      escolhida.roteiro.slice(0, indice).map((p, i) => ({
        ...p,
        id: `${escolhida.id}-${rodada}-${i}`,
        efeito: p.fase === 'falha' ? 'impacto' : p.fase === 'defesa' ? 'escudo' : undefined,
      })),
    [escolhida, indice, rodada],
  );
  const atual: PassoRoteiro | undefined = escolhida.roteiro[indice - 1];
  const status = ROTULO_STATUS[escolhida.status];
  const resolvidas = FALHAS.filter((f) => f.status === 'resolvido').length;

  return (
    <section id="falhas" className="pt-16" data-testid="painel-caos">
      <CabecalhoSecao numero="03" rotulo="Tente quebrar" titulo={<>Nenhuma falha vira sucesso silencioso.</>}>
        Escolha uma falha e assista à história dela: onde o problema bate, como o sistema se defende e o que a pessoa vê no celular. Dá para ir etapa
        por etapa.{' '}
        <span className="text-[#A9C6A1]">
          {resolvidas} de {FALHAS.length} resolvidas e testadas
        </span>
        ; as outras dizem o que falta.
      </CabecalhoSecao>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Cards: no celular, uma faixa com rolagem lateral; em telas largas, agrupados em coluna */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
          {FALHAS.map((f) => (
            <CardFalha key={f.id} f={f} ativa={f.id === escolhida.id} onClick={() => escolher(f)} />
          ))}
        </div>
        <div className="hidden space-y-4 lg:block lg:max-h-[880px] lg:overflow-auto lg:pr-2">
          {GRUPOS.map((g) => (
            <div key={g}>
              <div className="mb-1.5 text-[11px] uppercase tracking-[0.16em] text-cacau-500">{g}</div>
              <div className="space-y-1.5">
                {FALHAS.filter((f) => f.grupo === g).map((f) => (
                  <CardFalha key={f.id} f={f} ativa={f.id === escolhida.id} onClick={() => escolher(f)} />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Palco */}
        <div
          className="cartao-palco min-w-0 p-4 outline-none focus-visible:ring-2 focus-visible:ring-pessego-400 sm:p-5"
          tabIndex={0}
          aria-label="Simulação da falha. Setas para avançar ou voltar etapas; espaço para reproduzir ou pausar."
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              proxima();
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              anterior();
            } else if (e.key === ' ' && e.target === e.currentTarget) {
              e.preventDefault();
              if (tocando) setTocando(false);
              else reproduzir();
            }
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] uppercase tracking-[0.12em] text-cacau-500">{escolhida.grupo}</p>
              <h3 className="font-display text-[22px] font-medium leading-tight tracking-[-0.02em] text-creme-50 sm:text-[26px]">{escolhida.pergunta}</h3>
            </div>
            <span className={`shrink-0 px-2.5 py-1 text-[12.5px] font-semibold ring-1 ${status.cor}`}>{status.texto}</span>
          </div>

          {/* Player */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <BotaoPlayer onClick={anterior} disabled={indice === 0} titulo="Etapa anterior (←)">
              ⏮
            </BotaoPlayer>
            <button
              type="button"
              onClick={() => (tocando ? setTocando(false) : reproduzir())}
              className="min-w-[150px] bg-pessego-500 px-4 py-2 text-[14px] font-semibold text-creme-50 hover:bg-pessego-400"
              data-testid="falha-reproduzir"
            >
              {tocando ? '❚❚ Pausar' : terminou ? '↻ Ver de novo' : indice === 0 ? '▶ Reproduzir' : '▶ Continuar'}
            </button>
            <BotaoPlayer onClick={proxima} disabled={terminou} titulo="Próxima etapa (→)" testid="falha-proxima">
              ⏭
            </BotaoPlayer>
            <span className="px-2 font-numero text-[13.5px] tabular-nums text-cacau-300" data-testid="falha-etapa">
              Etapa {indice} de {total}
            </span>
            <span className="flex ring-1 ring-white/15" role="group" aria-label="Ritmo da reprodução">
              {(['normal', 'lento'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRitmo(r)}
                  aria-pressed={ritmo === r}
                  className={`px-2.5 py-1.5 text-[12px] ${ritmo === r ? 'bg-white/10 text-creme-50' : 'text-cacau-500 hover:text-creme-100'}`}
                >
                  {r === 'normal' ? 'Ritmo normal' : 'Lento'}
                </button>
              ))}
            </span>
            {escolhida.caos ? (
              <button
                type="button"
                onClick={fazerDeVerdade}
                className="ml-auto px-3 py-2 text-[13.5px] text-pessego-300 ring-1 ring-pessego-400/60 hover:bg-pessego-500/10"
              >
                {vivo.falhaAtiva?.id === escolhida.id ? '✓ Ligada no celular emulado ↑' : 'Fazer de verdade no celular emulado ↑'}
              </button>
            ) : (
              <span className="ml-auto self-center text-[12px] text-cacau-500">Provado por teste automatizado, sem alavanca ao vivo</span>
            )}
          </div>

          {/* Linha do tempo: uma faixa por etapa, na cor da fase; clicar leva àquela etapa */}
          <LinhaDoTempo roteiro={escolhida.roteiro} indice={indice} tocando={tocando} passoMs={passoMs} irPara={irParaEtapa} chave={`${rodada}-${indice}`} />

          <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,1fr)_210px]">
            <div className="min-w-0">
              <Diagrama
                key={`${escolhida.id}-${rodada}-${voltas}`}
                passos={passos}
                compacto
                animarInicio={voltas === 0}
                rotulo={`Simulação: ${escolhida.titulo}`}
              />
            </div>
            <div className="hidden flex-col items-center gap-2 xl:flex">
              <Celular largura={210}>
                <TelaSimulada falha={escolhida} terminou={terminou} indice={indice} />
              </Celular>
              <span className="text-[12px] text-cacau-500">o que a pessoa vê</span>
            </div>
          </div>

          {/* Legenda ao vivo */}
          <Legenda key={`${escolhida.id}-${rodada}-${indice}`} passo={atual} indice={indice} total={total} />

          {/* No celular e em telas médias, o que a pessoa vê vem logo depois da legenda */}
          <div className="mt-4 flex justify-center xl:hidden">
            <Celular largura={200}>
              <TelaSimulada falha={escolhida} terminou={terminou} indice={indice} />
            </Celular>
          </div>

          {/* Resumo: aparece quando a história termina */}
          {terminou && <Resumo falha={escolhida} />}

          {/* Detalhes técnicos, recolhidos */}
          <details className="mt-4 border-t border-white/10 pt-3 text-[13.5px]">
            <summary className="cursor-pointer text-[13px] font-semibold uppercase tracking-[0.12em] text-cacau-300 hover:text-creme-100">
              Por dentro: como resolvemos, código e testes
            </summary>
            <div className="mt-3 grid gap-4 md:grid-cols-[1.4fr_1fr]">
              <ul className="space-y-2 text-[14px] leading-snug text-creme-200">
                {escolhida.resolucao.map((r, i) => (
                  <li key={i} className={`border-l-2 pl-3 ${r.startsWith('Falta') ? 'border-[#D9B07A] text-[#D9B07A]' : 'border-pessego-500'}`}>
                    {r}
                  </li>
                ))}
              </ul>
              <div className="space-y-3">
                <div>
                  <h4 className="font-semibold uppercase tracking-[0.12em] text-cacau-300">Onde está no código</h4>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12px]">
                    {escolhida.onde.split(' · ').map((c) => (
                      <a key={c} href={`${REPO}/blob/main/${c}`} target="_blank" rel="noreferrer" className="text-pessego-300 underline">
                        {c}
                      </a>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold uppercase tracking-[0.12em] text-cacau-300">Testes que provam</h4>
                  {escolhida.testes.length ? (
                    <ul className="mt-1 space-y-1 text-creme-200">
                      {escolhida.testes.map((t) => (
                        <li key={t}>
                          <span className="text-[#A9C6A1]">✓</span> {t}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[#D9B07A]">Ainda sem teste automatizado.</p>
                  )}
                </div>
              </div>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}

function CardFalha({ f, ativa, onClick }: { f: Falha; ativa: boolean; onClick: () => void }) {
  const icone = f.status === 'resolvido' ? '✓' : f.status === 'parcial' ? '◐' : '✗';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativa}
      title={f.pergunta}
      className={`flex w-[200px] shrink-0 items-center justify-between gap-2 px-3 py-2.5 text-left transition-all lg:w-full ${
        ativa ? 'bg-pessego-500/20 ring-1 ring-pessego-400' : 'cartao-palco hover:bg-white/[0.05]'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold leading-tight text-creme-50">{f.titulo}</span>
        {f.caos && <span className="mt-0.5 block text-[11px] text-pessego-300">● dá para repetir ao vivo</span>}
      </span>
      <span className={`grid h-6 w-6 shrink-0 place-items-center text-[12px] ring-1 ${ROTULO_STATUS[f.status].cor}`}>{icone}</span>
    </button>
  );
}

function BotaoPlayer({ children, onClick, disabled, titulo, testid }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; titulo: string; testid?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={titulo}
      aria-label={titulo}
      className="px-3 py-2 text-[14px] text-creme-100 ring-1 ring-white/20 hover:bg-white/5 disabled:opacity-35"
      data-testid={testid}
    >
      {children}
    </button>
  );
}

function LinhaDoTempo({
  roteiro,
  indice,
  tocando,
  passoMs,
  irPara,
  chave,
}: {
  roteiro: PassoRoteiro[];
  indice: number;
  tocando: boolean;
  passoMs: number;
  irPara: (k: number) => void;
  chave: string;
}) {
  const fasesPresentes = (['normal', 'falha', 'defesa', 'desfecho'] as Fase[]).filter((f) => roteiro.some((p) => p.fase === f));
  return (
    <div className="mt-3">
      <div className="flex gap-1">
        {roteiro.map((p, i) => {
          const feito = i < indice;
          const atual = i === indice - 1;
          const cor = FASE[p.fase].cor;
          return (
            <button
              key={i}
              type="button"
              onClick={() => irPara(i + 1)}
              title={`Etapa ${i + 1} · ${FASE[p.fase].rotulo}: ${p.titulo}`}
              aria-label={`Ir para a etapa ${i + 1}: ${p.titulo}`}
              className="group relative h-3 flex-1 py-1"
            >
              <span className="block h-full w-full transition-colors" style={{ background: feito ? cor : 'rgba(255,255,255,0.1)', opacity: feito && !atual ? 0.75 : 1 }} />
              {atual && <span className="absolute inset-x-0 -bottom-0.5 -top-0.5 ring-1" style={{ boxShadow: `0 0 10px ${cor}`, borderColor: cor }} />}
              {/* A próxima etapa enche enquanto a reprodução está rodando */}
              {tocando && i === indice && (
                <span key={chave} className="etapa-enchendo absolute inset-x-0 top-1 h-1 bg-white/40" style={{ '--dur': `${passoMs}ms` } as React.CSSProperties} />
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-cacau-500">
        {fasesPresentes.map((f) => (
          <span key={f} className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-3" style={{ background: FASE[f].cor }} />
            {FASE[f].rotulo}
          </span>
        ))}
        <span className="ml-auto hidden sm:inline">← → avançam e voltam · espaço reproduz</span>
      </div>
    </div>
  );
}

/** A legenda da etapa atual: fase, o que aconteceu (em português) e o detalhe técnico. */
function Legenda({ passo, indice, total }: { passo?: PassoRoteiro; indice: number; total: number }) {
  if (!passo)
    return (
      <div className="legenda-entra mt-3 border-l-4 border-white/15 bg-black/20 px-4 py-3 text-[15.5px] text-cacau-300" data-testid="legenda-falha">
        Toque em <b className="text-creme-100">▶ Reproduzir</b> para assistir, ou avance etapa por etapa com <b className="text-creme-100">⏭</b> (ou as setas do
        teclado). Cada etapa explica o que aconteceu e o que o sistema fez.
      </div>
    );
  const f = FASE[passo.fase];
  return (
    <div className="legenda-entra mt-3 border-l-4 px-4 py-3" style={{ borderColor: f.cor, background: `${f.cor}14` }} aria-live="polite" data-testid="legenda-falha">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="px-2 py-0.5 text-[12px] font-bold uppercase tracking-[0.1em]" style={{ background: f.cor, color: '#1c1915' }}>
          {f.icone} {f.rotulo}
        </span>
        <span className="font-numero text-[12.5px] text-cacau-500">
          etapa {indice} de {total}
        </span>
        <span className="text-[16px] font-semibold text-creme-50">{passo.titulo}</span>
      </div>
      <p className="mt-2 text-[16.5px] leading-snug text-creme-100 sm:text-[17.5px]">{passo.narra}</p>
      {passo.detalhe && <p className="mt-1.5 font-mono text-[12px] text-cacau-500">por dentro: {passo.detalhe}</p>}
    </div>
  );
}

/** No fim da história: o problema, a defesa e o resultado, em uma linha cada. */
function Resumo({ falha }: { falha: Falha }) {
  const primeira = (fase: Fase) => falha.roteiro.find((p) => p.fase === fase);
  const linhas: { fase: Fase; texto?: string }[] = [
    { fase: 'falha', texto: primeira('falha')?.narra },
    { fase: 'defesa', texto: falha.roteiro.filter((p) => p.fase === 'defesa').map((p) => p.titulo).join(' · ') || undefined },
    { fase: 'desfecho', texto: primeira('desfecho')?.narra ?? falha.celular.texto },
  ];
  return (
    <div className="legenda-entra mt-3 grid gap-2 md:grid-cols-3" data-testid="resumo-falha">
      {linhas
        .filter((l) => l.texto)
        .map((l) => (
          <div key={l.fase} className="border-t-2 bg-black/20 px-3 py-2.5" style={{ borderColor: FASE[l.fase].cor }}>
            <div className="text-[11.5px] font-bold uppercase tracking-[0.12em]" style={{ color: FASE[l.fase].cor }}>
              {FASE[l.fase].icone} {FASE[l.fase].rotulo}
            </div>
            <p className="mt-1 text-[14px] leading-snug text-creme-200">{l.texto!.replace(/^(Problema|Defesa|Resultado|Hoje): /, '')}</p>
          </div>
        ))}
    </div>
  );
}

/** Uma tela do app, simplificada, com os textos reais de cada desfecho. */
function TelaSimulada({ falha, terminou, indice }: { falha: Falha; terminou: boolean; indice: number }) {
  // A tela do último passo já mostrado que define uma; no fim, a tela final da falha.
  const intermediaria = [...falha.roteiro.slice(0, indice)].reverse().find((p) => p.tela)?.tela;
  const c: TelaCelular | undefined = terminou ? falha.celular : intermediaria;
  if (!c) return <TelaEsperando indice={indice} />;
  return <TelaDesfecho key={c.titulo + c.tom} c={c} />;
}

function TelaEsperando({ indice }: { indice: number }) {
  return (
    <div className="flex h-full flex-col bg-creme-100 px-4 pt-12 text-tinta">
      <div className="text-[11px] uppercase tracking-[0.14em] text-tinta-suave">Glina</div>
      <div className="mt-6 font-display text-[24px] font-medium leading-[1.05] tracking-[-0.02em]">
        {indice <= 1 ? 'Confirme' : 'Quase'}
        <br />
        <span className="text-pessego-500">{indice <= 1 ? 'com seu rosto.' : 'lá…'}</span>
      </div>
      <div className="mt-6 space-y-2">
        {['Pagamento recebido', 'Registrando as cotas', 'Recibo pronto'].map((t, i) => (
          <div key={t} className="flex items-center gap-2 text-[12px]">
            <span className={`h-2.5 w-2.5 rounded-full ${i === 0 && indice > 3 ? 'bg-sucesso' : 'animate-pulse bg-tinta-suave/30'}`} />
            {t}
          </div>
        ))}
      </div>
    </div>
  );
}

function TelaDesfecho({ c }: { c: TelaCelular }) {
  const cor = c.cor === 'ok' ? 'var(--color-sucesso)' : c.cor === 'alerta' ? 'var(--color-alerta)' : 'var(--color-erro)';
  return (
    <div className="tela-simulada flex h-full flex-col bg-creme-100 px-4 pt-12 text-tinta">
      <div className="text-[11px] uppercase tracking-[0.14em] text-tinta-suave">Glina</div>
      <div className="mt-6 font-display text-[23px] font-medium leading-[1.05] tracking-[-0.02em]">
        {c.titulo}
        <br />
        <span style={{ color: cor }}>{c.tom}</span>
      </div>
      <div className="mt-auto mb-5">
        <div className="flex items-end gap-2">
          <Lina pose={c.cor === 'ok' ? 'comemorando' : c.cor === 'alerta' ? 'pensando' : 'explicando'} tamanho={64} className="shrink-0" />
          <div className="rounded-[14px] bg-white px-3 py-2 text-[11.5px] leading-snug shadow-sm">{c.texto}</div>
        </div>
        <div className="mt-3 rounded-full bg-cacau-900 py-2.5 text-center text-[12px] font-semibold text-creme-100">
          {c.cor === 'ok' ? 'Ver recibo' : c.cor === 'alerta' ? 'Ir para o início' : 'Tentar de novo'}
        </div>
      </div>
    </div>
  );
}
