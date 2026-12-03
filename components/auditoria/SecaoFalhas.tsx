'use client';

// Seção 3 · "Tente quebrar". Um card por falha testada. Ao escolher, o palco toca a simulação
// pronta (o mesmo raio-x da seção 2, passo a passo), mostra o que a pessoa vê no celular, como a
// arquitetura reage, onde está no código e qual teste prova. "Fazer de verdade" liga a mesma falha
// na sessão do celular emulado e leva até ele.

import { useEffect, useMemo, useState } from 'react';
import { Lina } from '@/components/Lina';
import { Diagrama } from './Diagrama';
import type { Passo } from './arquitetura';
import { FALHAS, ROTULO_STATUS, type Falha, type TelaCelular } from './falhas';
import { CabecalhoSecao, Celular, Registro } from './pecas';
import type { AoVivo } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';
const PASSO_MS = 1150;
const GRUPOS = ['Pix e webhook', 'Rede', 'Assinatura e acesso', 'Nível difícil'] as const;

export function SecaoFalhas({ vivo }: { vivo: AoVivo }) {
  const [escolhida, setEscolhida] = useState<Falha>(FALHAS[0]);
  const [indice, setIndice] = useState(0);
  const [rodada, setRodada] = useState(0);
  const [tocando, setTocando] = useState(false);

  // Toca o roteiro: um passo a cada PASSO_MS.
  useEffect(() => {
    if (!tocando) return;
    if (indice >= escolhida.roteiro.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fim do roteiro
      setTocando(false);
      return;
    }
    const t = setTimeout(() => setIndice((i) => i + 1), indice === 0 ? 350 : PASSO_MS);
    return () => clearTimeout(t);
  }, [tocando, indice, escolhida]);

  function simular(f: Falha = escolhida) {
    setEscolhida(f);
    setIndice(0);
    setRodada((r) => r + 1);
    setTocando(true);
  }

  async function fazerDeVerdade() {
    await vivo.ligarFalha(escolhida);
    document.getElementById('emulador')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const passos: Passo[] = useMemo(
    () => escolhida.roteiro.slice(0, indice).map((p, i) => ({ ...p, id: `${escolhida.id}-${rodada}-${i}` })),
    [escolhida, indice, rodada],
  );
  const terminou = indice >= escolhida.roteiro.length;
  const status = ROTULO_STATUS[escolhida.status];
  const resolvidas = FALHAS.filter((f) => f.status === 'resolvido').length;

  return (
    <section id="falhas" className="scroll-mt-20 pt-20" data-testid="painel-caos">
      <CabecalhoSecao numero="03" rotulo="Tente quebrar" titulo={<>Nenhuma falha vira sucesso silencioso.</>}>
        Cada card é uma falha que testamos. <b className="text-creme-100">Simular</b> toca a animação pronta e mostra como a arquitetura reage.{' '}
        <b className="text-creme-100">Fazer de verdade</b> liga a mesma falha no celular emulado para você conferir no sistema real.{' '}
        <span className="text-[#A9C6A1]">
          {resolvidas} de {FALHAS.length} resolvidas e testadas
        </span>
        ; as outras dizem o que falta.
      </CabecalhoSecao>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Cards */}
        <div className="space-y-5 lg:max-h-[860px] lg:overflow-auto lg:pr-2">
          {GRUPOS.map((g) => (
            <div key={g}>
              <div className="mb-2 text-[11px] uppercase tracking-[0.16em] text-cacau-500">{g}</div>
              <div className="space-y-2">
                {FALHAS.filter((f) => f.grupo === g).map((f) => {
                  const ativa = f.id === escolhida.id;
                  const st = ROTULO_STATUS[f.status];
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => simular(f)}
                      className={`card-falha block w-full p-3 text-left transition-all ${ativa ? 'bg-pessego-500/15 ring-1 ring-pessego-400' : 'cartao-palco hover:bg-white/[0.05]'}`}
                      aria-pressed={ativa}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[15px] font-semibold text-creme-50">{f.titulo}</span>
                        <span className={`shrink-0 px-1.5 py-0.5 text-[10.5px] ring-1 ${st.cor}`}>{f.status === 'resolvido' ? '✓' : f.status === 'parcial' ? '◐' : '✗'}</span>
                      </div>
                      <div className="mt-0.5 text-[13px] leading-snug text-cacau-300">{f.pergunta}</div>
                      {f.caos && <div className="mt-1.5 text-[11px] text-pessego-300">▶ dá para repetir ao vivo</div>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Palco da falha */}
        <div className="cartao-palco p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] text-cacau-300">{escolhida.grupo}</p>
              <h3 className="font-display text-[26px] font-medium tracking-[-0.02em] text-creme-50">{escolhida.pergunta}</h3>
            </div>
            <span className={`px-2.5 py-1 text-[12.5px] font-semibold ring-1 ${status.cor}`}>{status.texto}</span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => simular()} className="bg-pessego-500 px-4 py-2 text-[14px] font-semibold text-creme-50 hover:bg-pessego-400">
              {terminou && indice > 0 ? '↻ Simular de novo' : tocando ? '… simulando' : '▶ Simular'}
            </button>
            <button
              type="button"
              onClick={() => setTocando((v) => !v)}
              disabled={terminou}
              className="px-4 py-2 text-[14px] text-creme-100 ring-1 ring-white/20 hover:bg-white/5 disabled:opacity-40"
            >
              {tocando ? '❚❚ Pausar' : '▶ Continuar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTocando(false);
                setIndice(escolhida.roteiro.length);
              }}
              className="px-4 py-2 text-[14px] text-creme-100 ring-1 ring-white/20 hover:bg-white/5"
            >
              ⏭ Ver o resultado
            </button>
            {escolhida.caos ? (
              <button type="button" onClick={fazerDeVerdade} className="ml-auto px-4 py-2 text-[14px] text-pessego-300 ring-1 ring-pessego-400/60 hover:bg-pessego-500/10">
                {vivo.falhaAtiva?.id === escolhida.id ? '✓ Ligada no celular emulado ↑' : 'Fazer de verdade no celular emulado ↑'}
              </button>
            ) : (
              <span className="ml-auto self-center text-[12.5px] text-cacau-500">Provado por teste automatizado, sem alavanca ao vivo</span>
            )}
          </div>

          {/* Progresso do roteiro */}
          <div className="mt-4 flex gap-1" aria-hidden>
            {escolhida.roteiro.map((_, i) => (
              <span key={i} className={`h-1 flex-1 transition-colors ${i < indice ? 'bg-pessego-400' : 'bg-white/10'}`} />
            ))}
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_240px]">
            <div className="min-w-0">
              <Diagrama passos={passos} compacto rotulo={`Simulação: ${escolhida.titulo}`} />
              <div className="mt-3">
                <Registro passos={passos} alto={210} vazio="Toque em Simular." />
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Celular largura={230}>
                <TelaSimulada falha={escolhida} terminou={terminou} indice={indice} />
              </Celular>
              <span className="text-[12px] text-cacau-500">o que a pessoa vê</span>
            </div>
          </div>

          <div className="mt-5 grid gap-4 border-t border-white/10 pt-4 md:grid-cols-[1.4fr_1fr]">
            <div>
              <h4 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-cacau-300">Como a arquitetura reage</h4>
              <ul className="mt-2 space-y-2 text-[14.5px] leading-snug text-creme-200">
                {escolhida.resolucao.map((r, i) => (
                  <li key={i} className={`border-l-2 pl-3 ${r.startsWith('Falta') ? 'border-[#D9B07A] text-[#D9B07A]' : 'border-pessego-500'}`}>
                    {r}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3 text-[13px]">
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
        </div>
      </div>
    </section>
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
