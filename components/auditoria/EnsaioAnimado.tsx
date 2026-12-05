'use client';

// "Perdi o celular" onde o ensaio ao vivo não roda (por exemplo, em produção sem o controlador de
// recuperação publicado na rede). Mesma janela do ensaio ao vivo, com os dois celulares lado a lado e
// as mesmas etapas, mas as telas são desenhadas e avançam sozinhas: é uma animação, e a janela diz
// isso. O que prova o fluxo é o ensaio ao vivo (rede simulada) e os testes automatizados.

import { useEffect, useState } from 'react';
import { Aparelho, ETAPAS } from './EnsaioRecuperacao';

const RITMO_MS = 3600;
const COTAS = '18,41';

export function EnsaioAnimado({ aoFechar }: { aoFechar: () => void }) {
  // -1 = ainda não começou; ETAPAS.length = terminou.
  const [etapa, setEtapa] = useState(-1);
  const [tela, setTela] = useState({ l: 1440, a: 900 });
  const rodando = etapa >= 0 && etapa < ETAPAS.length;
  const fim = etapa >= ETAPAS.length;

  useEffect(() => {
    const medir = () => setTela({ l: window.innerWidth, a: window.innerHeight });
    medir();
    window.addEventListener('resize', medir);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    document.addEventListener('keydown', esc);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('resize', medir);
      document.removeEventListener('keydown', esc);
      document.documentElement.style.overflow = '';
    };
  }, [aoFechar]);

  useEffect(() => {
    if (!rodando) return;
    const t = setTimeout(() => setEtapa((e) => e + 1), RITMO_MS);
    return () => clearTimeout(t);
  }, [etapa, rodando]);

  const id = ETAPAS[Math.min(Math.max(etapa, 0), ETAPAS.length - 1)].id;
  const passou = (alvo: (typeof ETAPAS)[number]['id']) => etapa >= ETAPAS.findIndex((e) => e.id === alvo);
  const perdido = passou('perder');
  const semAcesso = passou('troca');
  const larguraCelular = Math.max(220, Math.min(380, (tela.l - 520) / 2));
  const alturaCelular = tela.a - 150;

  return (
    <div className="rolagem-creme fixed inset-0 z-[80] overflow-auto bg-[#151311]/[0.97] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Perdi o celular: animação" data-testid="ensaio-animado">
      <div className="mx-auto flex min-h-full max-w-[1600px] flex-col gap-4 p-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-[#D9B07A]">Animação · nível difícil</div>
            <h2 className="mt-1 font-display text-[24px] font-semibold text-creme-50">Perdi o celular: dois aparelhos, a mesma conta</h2>
            <p className="mt-1 max-w-[760px] text-[13.5px] leading-snug text-cacau-300">
              Nesta publicação o ensaio é uma animação: as telas abaixo são desenhadas, não o app rodando. O mesmo fluxo roda ao vivo, com o app de verdade nos
              dois celulares, na rede simulada, e é verificado pelos testes automatizados.
            </p>
          </div>
          <button type="button" onClick={aoFechar} className="shrink-0 px-3 py-2 text-[13px] text-cacau-300 ring-1 ring-white/15 hover:bg-white/5" data-testid="ensaio-fechar">
            ✕ Fechar (Esc)
          </button>
        </header>

        <div className="flex flex-wrap items-start justify-center gap-6">
          <Aparelho
            rotulo="Celular antigo"
            selo={semAcesso ? { texto: 'sem acesso: a sessão caiu', cor: '#E39A80' } : perdido ? { texto: 'perdido · sessão ainda aberta', cor: '#E39A80' } : { texto: 'do investidor', cor: '#A9C6A1' }}
            apagado={perdido}
            largura={larguraCelular}
            alturaMax={alturaCelular}
          >
            <TelaAntiga etapa={etapa} id={id} fim={fim} />
            {/* Perdido: a tela continua lá (a sessão segue aberta), mas o aparelho está fora do alcance. Na espera,
                o alerta acende nele: é por ali que o dono pode cancelar. */}
            {perdido && !semAcesso && id !== 'bloqueio' && <div className="absolute inset-0 z-10 bg-[#0d0c0a]/45" aria-hidden />}
          </Aparelho>
          <Aparelho
            rotulo="Celular novo"
            selo={fim || passou('entrar') ? { texto: 'com a chave nova', cor: '#A9C6A1' } : passou('pedir') ? { texto: 'sem acesso ainda', cor: '#D9B07A' } : { texto: 'ainda na caixa', cor: '#8A847B' }}
            largura={larguraCelular}
            alturaMax={alturaCelular}
          >
            <TelaNova etapa={etapa} id={id} fim={fim} />
            {!passou('pedir') && <div className="absolute inset-0 z-10 bg-[#0d0c0a]/80" aria-hidden />}
          </Aparelho>

          <aside className="rolagem-creme cartao-palco flex w-[min(100%,440px)] flex-col gap-3 overflow-auto p-4" style={{ maxHeight: alturaCelular + 40 }}>
            <ol className="flex flex-col gap-1.5" data-testid="ensaio-etapas">
              {ETAPAS.map((e, i) => {
                const feito = i < etapa;
                const agora = i === etapa;
                return (
                  <li key={e.id} className={`border-l-2 px-3 py-1.5 ${agora ? 'border-pessego-400 bg-pessego-500/[0.12]' : feito ? 'border-[#7FA37A]' : 'border-white/10'}`}>
                    <div className={`text-[13.5px] font-semibold ${agora ? 'text-creme-50' : feito ? 'text-[#A9C6A1]' : 'text-cacau-500'}`}>
                      {feito ? '✓' : agora ? '●' : '○'} {i + 1}. {e.titulo}
                    </div>
                    {agora && <p className="mt-0.5 text-[12.5px] leading-snug text-cacau-300">{e.explica}</p>}
                  </li>
                );
              })}
            </ol>
            {etapa < 0 && (
              <button type="button" onClick={() => setEtapa(0)} className="min-h-[44px] bg-pessego-500 px-4 font-display text-[14px] font-semibold text-tinta hover:bg-pessego-400" data-testid="ensaio-comecar">
                ▶ Começar a animação
              </button>
            )}
            {fim && (
              <>
                <section className="border-l-2 border-[#7FA37A] bg-[#7FA37A]/[0.08] px-3 py-2.5" data-testid="ensaio-fim">
                  <h3 className="text-[12px] uppercase tracking-[0.12em] text-[#A9C6A1]">O que aconteceu · acesso recuperado</h3>
                  <p className="mt-1.5 text-[13px] leading-snug text-creme-100">
                    Mesma conta, mesmas cotas. A chave perdida saiu e a nova entrou, na mesma operação. O celular antigo perdeu até a sessão aberta. Ninguém
                    consegue mexer nas cotas sozinho, nem a Glina.
                  </p>
                </section>
                <button type="button" onClick={() => setEtapa(0)} className="min-h-[40px] px-4 text-[13px] text-creme-100 ring-1 ring-white/20 hover:bg-white/5">
                  ↻ Ver de novo
                </button>
              </>
            )}
            <p className="border-l-2 border-[#D9B07A] pl-3 text-[12px] leading-snug text-cacau-300">
              Animação, não é o servidor. A prova: o ensaio ao vivo na rede simulada e os testes de contrato, servidor e navegador.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

// ── Telas desenhadas ───────────────────────────────────────────────────────────────────────────
// Imitam o app (fundo creme, tipografia da marca) com o mínimo para a etapa ser entendida.

function Moldura({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col gap-5 bg-creme-100 px-7 pb-10 pt-20 text-tinta">{children}</div>;
}

function Titulo({ children, tom }: { children: React.ReactNode; tom?: React.ReactNode }) {
  return (
    <h3 className="font-display text-[44px] font-medium leading-[1.02] tracking-[-0.02em]">
      {children}
      {tom && <span className="block text-[#8A6A47]">{tom}</span>}
    </h3>
  );
}

function Cartao({ children, cor = '#e7e2d8' }: { children: React.ReactNode; cor?: string }) {
  return (
    <div className="rounded-3xl px-5 py-4 text-[19px] leading-snug" style={{ background: cor }}>
      {children}
    </div>
  );
}

function TelaAntiga({ etapa, id, fim }: { etapa: number; id: string; fim: boolean }) {
  if (etapa < 0 || id === 'preparar')
    return (
      <Moldura>
        <p className="text-[16px] uppercase tracking-[0.14em] text-[#8A6A47]">glina</p>
        <Titulo tom="no fundo global.">Suas cotas</Titulo>
        <Cartao>
          <div className="font-numero text-[48px] leading-none">{COTAS}</div>
          <div className="mt-1 text-[16px] text-[#6b645b]">cotas · registradas no seu nome</div>
        </Cartao>
        <p className="text-[17px] text-[#6b645b]">Compra concluída. O recibo tem o link para conferir o registro.</p>
      </Moldura>
    );
  if (id === 'ativar')
    return (
      <Moldura>
        <Titulo tom="de emergência.">Seu kit</Titulo>
        <Cartao>
          <QrDesenhado />
          <p className="mt-2 text-[16px] text-[#6b645b]">Uma folha com um QR. Imprima ou salve em PDF. A Glina não guarda cópia.</p>
        </Cartao>
        <p className="text-[18px] font-semibold text-[#4f7a4a]">✓ Kit criado com a chave deste celular</p>
      </Moldura>
    );
  if (fim || id === 'troca' || id === 'entrar')
    return (
      <Moldura>
        <Titulo tom="primeiro.">Entre</Titulo>
        <Cartao>Este aparelho não tem mais acesso a esta conta. A sessão que estava aberta foi encerrada.</Cartao>
      </Moldura>
    );
  if (id === 'bloqueio')
    return (
      <Moldura>
        <div className="rounded-2xl border-2 border-[#B5543A] bg-[#f6e3dc] px-4 py-3">
          <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#B5543A]">Alerta</p>
          <p className="mt-1 text-[19px] leading-snug">Alguém pediu para recuperar sua conta num outro celular. Suas cotas estão bloqueadas durante a espera.</p>
        </div>
        <button type="button" tabIndex={-1} className="rounded-full border-2 border-[#B5543A] px-6 py-4 text-[19px] font-semibold text-[#B5543A]">
          Não fui eu · Cancelar
        </button>
      </Moldura>
    );
  // perder, pedir, guardioes: o celular está perdido, ainda com a sessão aberta.
  return (
    <Moldura>
      <p className="text-[16px] uppercase tracking-[0.14em] text-[#8A6A47]">glina</p>
      <Titulo tom="no fundo global.">Suas cotas</Titulo>
      <Cartao>
        <div className="font-numero text-[48px] leading-none">{COTAS}</div>
        <div className="mt-1 text-[16px] text-[#6b645b]">cotas · registradas no seu nome</div>
      </Cartao>
    </Moldura>
  );
}

function TelaNova({ etapa, id, fim }: { etapa: number; id: string; fim: boolean }) {
  if (etapa < 0 || id === 'preparar' || id === 'ativar' || id === 'perder')
    return (
      <Moldura>
        <p className="text-[16px] uppercase tracking-[0.14em] text-[#8A6A47]">glina</p>
        <Titulo tom="global.">Fundo</Titulo>
      </Moldura>
    );
  if (id === 'pedir')
    return (
      <Moldura>
        <Titulo tom="meu celular.">Perdi</Titulo>
        <Cartao>
          <QrDesenhado />
          <p className="mt-2 text-[16px] text-[#6b645b]">Lendo o QR do kit de emergência…</p>
        </Cartao>
        <p className="text-[18px] font-semibold text-[#4f7a4a]">✓ Chave nova criada neste celular</p>
        <p className="text-[17px] text-[#6b645b]">O kit confirmou o pedido. Nada muda ainda.</p>
      </Moldura>
    );
  if (id === 'guardioes')
    return (
      <Moldura>
        <Titulo tom="confere.">A Glina</Titulo>
        <Cartao>
          <p className="font-semibold text-[#4f7a4a]">✓ Kit de emergência</p>
          <p className="mt-1 font-semibold text-[#4f7a4a]">✓ Verificação Glina</p>
          <p className="mt-2 text-[16px] text-[#6b645b]">Duas partes independentes. A Glina sozinha nunca abre nem aprova um pedido.</p>
        </Cartao>
      </Moldura>
    );
  if (id === 'bloqueio')
    return (
      <Moldura>
        <Titulo tom="de segurança.">Espera</Titulo>
        <Cartao>
          <div className="font-numero text-[48px] leading-none">72 h</div>
          <p className="mt-1 text-[16px] text-[#6b645b]">As cotas ficam bloqueadas. O celular antigo pode cancelar se não foi você.</p>
        </Cartao>
      </Moldura>
    );
  if (id === 'troca')
    return (
      <Moldura>
        <Titulo tom="trocada.">Chave</Titulo>
        <Cartao>A chave nova entrou e a perdida saiu, na mesma operação. Mesmo endereço.</Cartao>
      </Moldura>
    );
  // entrar / fim
  return (
    <Moldura>
      <p className="text-[18px] font-semibold text-[#4f7a4a]">✓ Acesso restaurado</p>
      <Titulo tom="no fundo global.">Suas cotas</Titulo>
      <Cartao>
        <div className="font-numero text-[48px] leading-none">{COTAS}</div>
        <div className="mt-1 text-[16px] text-[#6b645b]">{fim ? 'mesma conta, mesmas cotas' : 'cotas · registradas no seu nome'}</div>
      </Cartao>
    </Moldura>
  );
}

/** QR decorativo (não abre nada): só para a etapa do kit ser reconhecível. */
function QrDesenhado() {
  const cel = [
    '1111111010111',
    '1000001001001',
    '1011101011101',
    '1011101000101',
    '1011101011101',
    '1000001010001',
    '1111111010111',
    '0000000011000',
    '1101011100110',
    '0110100101011',
    '1011011010101',
    '0100110011010',
    '1110101101011',
  ];
  return (
    <svg viewBox="0 0 13 13" className="h-36 w-36" aria-hidden shapeRendering="crispEdges">
      {cel.flatMap((linha, y) => [...linha].map((c, x) => (c === '1' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#2a2622" /> : null)))}
    </svg>
  );
}
