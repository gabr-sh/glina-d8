'use client';

// Seção 2 · o app real dentro de um celular emulado, lado a lado com o raio-x da arquitetura.
// O iframe abre /app com o mesmo código de sessão: cada toque no app vira um passo no diagrama
// (telas avisadas pelo próprio app) e cada evento do servidor acende a peça correspondente.
// "Expandir" só troca o layout do mesmo elemento (o iframe não recarrega e a jornada continua).

import { useEffect, useMemo, useState } from 'react';
import { Diagrama } from './Diagrama';
import { marcosDaJornada, passosAoVivo, TELA_APP } from './arquitetura';
import { FALHAS } from './falhas';
import { BotaoControle, CabecalhoSecao, Celular, Cronometro, Marcos, Registro } from './pecas';
import type { AoVivo } from './useAoVivo';

export function SecaoEmulador({ vivo }: { vivo: AoVivo }) {
  const [expandido, setExpandido] = useState(false);
  const [foco, setFoco] = useState(false);
  const [recarga, setRecarga] = useState(0);

  const passos = useMemo(() => passosAoVivo(vivo.painel, vivo.telas), [vivo.painel, vivo.telas]);
  const marcos = marcosDaJornada(vivo.painel, vivo.telas);
  const telaAtual = vivo.telas[vivo.telas.length - 1];

  useEffect(() => {
    if (!expandido) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setExpandido(false);
    document.addEventListener('keydown', esc);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.documentElement.style.overflow = '';
    };
  }, [expandido]);

  const larguraCelular = expandido ? 'min(400px, calc((100dvh - 120px) * 0.469 + 22px))' : 'min(340px, 86vw)';

  return (
    <section id="emulador" className="scroll-mt-20 pt-20">
      <CabecalhoSecao numero="02" rotulo="Por dentro, ao vivo" titulo={<>O app real à esquerda da tela. A arquitetura, acendendo, à direita.</>}>
        Use o celular emulado como se fosse o seu. Cada toque e cada resposta do servidor aparecem no diagrama: quando o Pix é confirmado, quando algo é
        gravado na blockchain e qual link público prova isso. Se der erro, você vê onde e o que o sistema fez.
      </CabecalhoSecao>

      <div className={`grade-emulador ${expandido ? 'expandida' : ''} ${foco ? 'foco' : ''}`} data-testid="emulador">
        {/* Barra de controles */}
        <div className="area-barra flex flex-wrap items-center gap-2">
          <BotaoControle onClick={vivo.reiniciar} titulo="Nova sessão: diagrama, registro e cronômetro do zero">
            ↻ Reiniciar
          </BotaoControle>
          <BotaoControle onClick={vivo.recomecarDoZero} titulo="Sai do acesso neste navegador para ver a criação da passkey de novo">
            ⟲ Usuário novo
          </BotaoControle>
          <BotaoControle onClick={() => setRecarga((r) => r + 1)}>⟳ Recarregar app</BotaoControle>
          <BotaoControle href={vivo.linkApp || '/app'}>↗ Outra aba</BotaoControle>
          <label className="flex items-center gap-2 px-3 py-1.5 text-[13.5px] text-creme-100 ring-1 ring-white/15">
            <span className="text-cacau-300">Falha:</span>
            <select
              value={vivo.falhaAtiva?.id ?? ''}
              onChange={(e) => vivo.ligarFalha(FALHAS.find((f) => f.id === e.target.value))}
              className="bg-cacau-900 py-0.5 text-creme-50 outline-none"
              aria-label="Ligar uma falha nesta sessão"
            >
              <option value="">nenhuma</option>
              {FALHAS.filter((f) => f.caos).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.titulo}
                </option>
              ))}
            </select>
          </label>
          <span className="ml-auto flex gap-2">
            {expandido && (
              <BotaoControle onClick={() => setFoco((v) => !v)} ativo={foco}>
                {foco ? '◧ Mostrar a arquitetura' : '◻ Só o app'}
              </BotaoControle>
            )}
            <BotaoControle onClick={() => setExpandido((v) => !v)} ativo={expandido} titulo={expandido ? 'Sair (Esc)' : 'Tela cheia'}>
              {expandido ? '✕ Sair da tela cheia' : '⤢ Tela cheia'}
            </BotaoControle>
          </span>
        </div>

        {/* Lateral: marcos + cronômetro */}
        <div className="area-passos cartao-palco flex flex-col gap-4 p-4">
          <Cronometro segundos={vivo.segundos} concluido={!!vivo.atual?.concluidoEm} />
          <div>
            <div className="mb-2 text-[12px] uppercase tracking-[0.14em] text-cacau-500">Tela agora</div>
            <div className="text-[15px] text-creme-50">{telaAtual ? (TELA_APP[telaAtual.tela]?.titulo ?? telaAtual.tela) : 'Abrindo o app…'}</div>
            {telaAtual && TELA_APP[telaAtual.tela]?.detalhe && <div className="text-[12.5px] text-cacau-300">{TELA_APP[telaAtual.tela]?.detalhe}</div>}
          </div>
          <Marcos marcos={marcos} compacto={expandido} />
          {vivo.falhaAtiva && (
            <p className="border-l-2 border-[#D9B07A] pl-3 text-[13px] text-[#D9B07A]">
              Falha ligada: <b>{vivo.falhaAtiva.titulo}</b>. Faça uma compra e veja o diagrama reagir.
            </p>
          )}
        </div>

        {/* Celular */}
        <div className="area-celular flex justify-center">
          <Celular largura={larguraCelular}>
            {vivo.sessao ? (
              <iframe
                key={`${vivo.sessao}-${vivo.geracao}-${recarga}`}
                src={`/app?s=${vivo.sessao}`}
                title="App Glina rodando no celular emulado"
                className="absolute inset-0 h-full w-full border-0"
                allow="publickey-credentials-get *; publickey-credentials-create *; clipboard-write"
              />
            ) : null}
          </Celular>
        </div>

        {/* Diagrama */}
        <div className="area-diagrama cartao-palco p-3">
          <div className="flex items-center justify-between px-2 pb-1">
            <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Raio-x da arquitetura · sessão {vivo.sessao}</span>
            <span className="flex gap-3 text-[11px] text-cacau-500">
              <Legenda cor="#A9C6A1" texto="ok" />
              <Legenda cor="#D9B07A" texto="defesa" />
              <Legenda cor="#E39A80" texto="erro" />
              <Legenda cor="#8FB8D9" texto="blockchain" />
            </span>
          </div>
          <Diagrama passos={passos} rotulo="Raio-x da arquitetura ao vivo" />
        </div>

        {/* Registro */}
        <div className="area-registro cartao-palco p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Registro passo a passo</span>
            <span className="text-[11px] text-cacau-500">{passos.length} passos</span>
          </div>
          <Registro passos={passos} alto={expandido ? 9999 : 300} />
        </div>
      </div>
    </section>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block h-2 w-2" style={{ background: cor }} />
      {texto}
    </span>
  );
}
