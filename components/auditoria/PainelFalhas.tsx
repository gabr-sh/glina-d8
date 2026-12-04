'use client';

// "Tente quebrar", agora dentro da seção Por dentro, ao lado do celular emulado.
//
// Antes, as falhas tinham seção própria com um diagrama roteirizado (uma animação escrita à mão
// para cada falha). Na mentoria veio a pergunta certa: como provar que aquilo não é só um desenho?
// Agora não há desenho. Escolher uma falha liga a falha DE VERDADE no servidor, só nesta sessão,
// e "Simular falha ao vivo" faz o celular emulado comprar sozinho: o que o diagrama mostra é o que o
// servidor registrou. Cada falha abre embaixo dela mesma, com o botão e uma chave para ligar a falha
// e fazer a compra à mão. "Perdi o celular" tem um ensaio próprio, com dois celulares (o perdido e o
// novo). O que não dá para provocar nesta publicação (por exemplo, sem o contrato v2 na rede) vira
// uma animação do roteiro no diagrama, sempre dita como animação, com o teste que prova embaixo.

import { useState, type ReactNode } from 'react';

import { Lina } from '@/components/Lina';
import { FALHAS, type Falha } from './falhas';
import type { AoVivo } from './useAoVivo';

export type EstadoPiloto = {
  falha: Falha | null;
  etapa: 'reiniciando' | 'ligando' | 'aguardando-app' | 'rodando' | 'fim';
  mensagem?: string;
  /** Sessão de antes do reinício: a falha só é ligada quando a sessão nova já estiver carregada. */
  sessaoAntiga?: string | null;
};

const GRUPOS = ['Pix e webhook', 'Rede', 'Assinatura e acesso', 'Nível difícil'] as const;

type Capacidades = { liquidacaoAtomica: boolean; recuperacao: boolean } | undefined;

/** Dá para provocar ao vivo: existe uma alavanca (no servidor ou no piloto) e esta publicação tem a peça. */
export const aoVivo = (f: Falha | null, caps?: Capacidades) => !f || ((!!f.caos || !!f.piloto) && (!f.exige || !!caps?.[f.exige]));

const TEXTO_ETAPA: Record<EstadoPiloto['etapa'], string> = {
  reiniciando: 'Abrindo uma sessão nova…',
  ligando: 'Ligando a falha no servidor…',
  'aguardando-app': 'Esperando o app abrir…',
  rodando: 'O celular está comprando sozinho. Acompanhe o diagrama.',
  fim: 'Pronto. Confira o diagrama e o registro passo a passo.',
};

export function PainelFalhas({
  vivo,
  escolhida,
  aoEscolher,
  piloto,
  aoReproduzir,
  aoParar,
  animando,
  aoAnimar,
  aoAbrirEnsaio,
}: {
  vivo: AoVivo;
  /** `null` = jornada normal, sem falha. */
  escolhida: Falha | null;
  aoEscolher: (f: Falha | null) => void;
  piloto: EstadoPiloto | null;
  aoReproduzir: (f: Falha | null) => void;
  aoParar: () => void;
  /** Falha cuja animação está tocando no diagrama (ou null). */
  animando: Falha | null;
  aoAnimar: (f: Falha | null) => void;
  aoAbrirEnsaio: () => void;
}) {
  const caps = vivo.placar?.capacidades;
  // Item aberto na lista ('normal' = jornada normal). Um por vez: abrir outro fecha o anterior.
  const [aberto, setAberto] = useState<string | null>(null);
  const rodando = !!piloto && piloto.etapa !== 'fim';

  function alternar(id: string, f: Falha | null) {
    if (aberto === id) {
      setAberto(null);
      return;
    }
    setAberto(id);
    aoEscolher(f);
    // Uma falha ligada à mão não fica esquecida ligada ao abrir outra: só uma falha por vez, como no
    // servidor. Com o piloto rodando, quem manda na falha é ele.
    if (!rodando && vivo.falhaAtiva && vivo.falhaAtiva.id !== f?.id) void vivo.ligarFalha();
  }

  // O andamento do piloto aparece dentro do item que ele está reproduzindo.
  const pilotoDe = (f: Falha | null) => !!piloto && (piloto.falha?.id ?? null) === (f?.id ?? null);

  const detalhe = (f: Falha | null, aberta: boolean) => {
    // O conteúdo das falhas fechadas continua montado (para a sanfona animar o fechamento); só a aberta
    // leva os data-testid, para não haver dois botões com o mesmo nome nos testes.
    const id = (t: string) => (aberta ? t : undefined);
    const deste = pilotoDe(f);
    const rodandoAqui = deste && rodando;
    const botaoAnimacao = (f: Falha, principal: boolean) => {
      const tocando = animando?.id === f.id;
      return (
        <button
          type="button"
          onClick={() => aoAnimar(tocando ? null : f)}
          onMouseDown={semFocoNoClique}
          className={
            principal
              ? `min-h-[44px] px-4 font-display text-[14px] font-semibold ${tocando ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-[#D9B07A] text-tinta hover:bg-[#E3BE8C]'}`
              : 'self-start text-left text-[12.5px] text-cacau-300 underline underline-offset-4 hover:text-creme-100'
          }
          data-testid={id('ver-animacao')}
        >
          {tocando ? '■ Parar a animação' : principal ? '▶ Ver a animação no diagrama' : 'ou veja a animação do roteiro'}
        </button>
      );
    };
    const prova = (f: Falha) => (
      <>
        <ul className="list-disc space-y-1 pl-4">
          {f.resolucao.slice(0, 2).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p>
          <span className="text-cacau-500">Código:</span> <code className="text-pessego-300">{f.onde}</code>
        </p>
        <p>
          <span className="text-cacau-500">Testes:</span> {f.testes.join(' · ')}
        </p>
      </>
    );
    // Perdi o celular: ensaio com dois celulares, o perdido e o novo.
    if (f?.ensaio) {
      const pode = !!caps?.recuperacao;
      return (
        <div className="flex flex-col gap-2 text-[12.5px] leading-snug text-cacau-300">
          <p className="text-[13px] font-semibold leading-snug text-creme-50">{f.pergunta}</p>
          <button
            type="button"
            disabled={!pode}
            onClick={aoAbrirEnsaio}
            onMouseDown={semFocoNoClique}
            className="min-h-[44px] bg-pessego-500 px-4 font-display text-[14px] font-semibold text-tinta hover:bg-pessego-400 disabled:cursor-not-allowed disabled:opacity-40"
            data-testid={id('abrir-ensaio')}
          >
            ▶ Simular ao vivo em dois aparelhos
          </button>
          {!pode && <p className="text-[#D9B07A]">O contrato de recuperação ainda não está publicado nesta rede. Enquanto isso, veja a animação; rodando local, o ensaio funciona.</p>}
          {botaoAnimacao(f, !pode)}
          {prova(f)}
        </div>
      );
    }
    if (!aoVivo(f, caps) && f) {
      return (
        <div className="flex flex-col gap-2 text-[12.5px] leading-snug text-cacau-300">
          <p className="text-[13px] font-semibold leading-snug text-creme-50">{f.pergunta}</p>
          <p className="text-[#D9B07A]">
            {f.exige
              ? 'Esta publicação ainda não tem o contrato v2 na rede, então aqui o roteiro é uma animação. Rodando local (rede simulada), dá para provocar ao vivo.'
              : 'Não dá para provocar pelo navegador: o diagrama mostra a animação do roteiro, e a prova é o teste automatizado.'}
          </p>
          {botaoAnimacao(f, true)}
          {prova(f)}
        </div>
      );
    }
    const ligadaAqui = !!f && vivo.falhaAtiva?.id === f.id;
    return (
      <div className="flex flex-col gap-2.5">
        <p className="text-[13px] font-semibold leading-snug text-creme-50">{f ? f.pergunta : 'A compra completa, do Pix ao recibo, sem defeito nenhum.'}</p>
        <button
          type="button"
          onClick={() => (rodandoAqui ? aoParar() : aoReproduzir(f))}
          onMouseDown={semFocoNoClique}
          className={`min-h-[44px] px-4 font-display text-[14px] font-semibold ${rodandoAqui ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-pessego-500 text-tinta hover:bg-pessego-400'}`}
          data-testid={id('reproduzir-ao-vivo')}
        >
          {rodandoAqui ? '■ Parar' : f ? '▶ Simular falha ao vivo' : '▶ Simular jornada ao vivo'}
        </button>
        {/* A chave liga a falha sem o piloto: quem avalia faz a compra tocando no celular emulado. */}
        {f && !rodandoAqui && (
          <button
            type="button"
            role="switch"
            aria-checked={ligadaAqui}
            onClick={() => vivo.ligarFalha(ligadaAqui ? undefined : f)}
            onMouseDown={semFocoNoClique}
            className="flex min-h-[36px] items-center gap-2.5 text-left text-[12.5px] text-cacau-300 hover:text-creme-100"
            data-testid={id('chave-falha')}
          >
            <span className={`relative h-[18px] w-[34px] shrink-0 rounded-full transition-colors ${ligadaAqui ? 'bg-[#D9B07A]' : 'bg-[#5E5750]'}`}>
              <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full transition-all ${ligadaAqui ? 'left-[18px] bg-cacau-900' : 'left-[2px] bg-cacau-300'}`} />
            </span>
            {ligadaAqui ? 'Falha ligada: faça a compra no celular' : 'Ligar a falha e fazer eu mesmo'}
          </button>
        )}
        {f && !rodandoAqui && botaoAnimacao(f, false)}
        {deste && piloto && (
          <p className="text-[12.5px] leading-snug text-[#D9B07A]" aria-live="polite" data-testid={id('piloto-estado')}>
            {piloto.mensagem ?? TEXTO_ETAPA[piloto.etapa]}
          </p>
        )}
      </div>
    );
  };

  return (
    <div id="falhas" className="area-falhas cartao-palco flex scroll-mt-24 flex-col gap-3 p-4" data-testid="painel-caos" data-tour="falhas">
      <div>
        <div className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Tente quebrar</div>
        <p className="mt-1 text-[13px] leading-snug text-cacau-300">Toque numa falha para abrir. Ela acontece de verdade no servidor, só nesta sessão.</p>
      </div>

      <div className="flex flex-col gap-2.5" aria-label="Falhas para testar">
        <ItemFalha titulo="Jornada normal" sub="sem falha" aoVivo aberto={aberto === 'normal'} onClick={() => alternar('normal', null)}>
          {detalhe(null, aberto === 'normal')}
        </ItemFalha>
        {GRUPOS.map((g) => (
          <div key={g} className="flex flex-col gap-1" data-tour={g === 'Nível difícil' ? 'nivel-dificil' : undefined}>
            <div className="pt-1 text-[11px] uppercase tracking-[0.12em] text-cacau-500">{g}</div>
            {FALHAS.filter((f) => f.grupo === g).map((f) => (
              <ItemFalha
                key={f.id}
                titulo={f.titulo}
                sub={f.ensaio ? (caps?.recuperacao ? 'ao vivo · 2 aparelhos' : 'animação e teste') : aoVivo(f, caps) ? 'ao vivo' : 'animação e teste'}
                aoVivo={f.ensaio ? !!caps?.recuperacao : aoVivo(f, caps)}
                aberto={aberto === f.id}
                ligada={vivo.falhaAtiva?.id === f.id}
                onClick={() => alternar(f.id, f)}
              >
                {detalhe(f, aberto === f.id)}
              </ItemFalha>
            ))}
          </div>
        ))}
      </div>

      <OficinaDaLina />
    </div>
  );
}

/**
 * Pé do painel, no espaço que sobra embaixo da lista: a Lina (mascote oficial, pose "prancheta",
 * a de macacão, sem nenhuma alteração no desenho dela) em pé no meio de peças desmontadas, e um
 * balão dando boas-vindas à oficina de testes. As peças são desenho nosso, nas cores do palco.
 * Só em telas largas, onde a coluna tem altura sobrando; no celular, a lista vem direto.
 */
function OficinaDaLina() {
  return (
    <div className="mt-auto hidden flex-col items-center gap-1 pt-6 lg:flex" data-testid="oficina-lina">
      {/* Balão de fala: cantos bem redondos e um rabicho curvo descendo até a cabeça da Lina. */}
      <p className="relative mb-5 max-w-[240px] rounded-[22px] bg-creme-100 px-4 py-3 text-center text-[13.5px] leading-snug text-tinta">
        <svg className="absolute -bottom-[16px] left-1/2 -ml-[8px]" width="26" height="18" viewBox="0 0 26 18" aria-hidden>
          <path d="M4 0 Q9 10 1 18 Q17 11 22 0 Z" fill="#F4F2ED" />
        </svg>
        <span className="relative">
          <b className="font-semibold">Bem-vindos à nossa oficina de testes!</b> Escolha uma peça e tente quebrar.
        </span>
      </p>
      <div className="relative flex flex-col items-center">
        <Lina pose="prancheta" tamanho={132} className="relative z-10" />
        <PecasDesmontadas />
      </div>
    </div>
  );
}

/** Peças soltas no chão da oficina: engrenagem, porca, parafuso, mola e uma chave de boca. Sobe 69 px
 *  por baixo da Lina para os pés dela pisarem na linha do chão (os pés ficam a ~11 px do pé da imagem). */
function PecasDesmontadas() {
  const dentes = Array.from({ length: 8 }, (_, k) => k * 45);
  return (
    <svg viewBox="0 0 240 62" className="-mt-[69px] h-auto w-full max-w-[240px]" aria-hidden>
      <line x1="6" y1="58" x2="234" y2="58" stroke="#5E5750" strokeWidth="1.2" />
      {/* engrenagem grande, encostada à esquerda */}
      <g transform="translate(40 36)" stroke="#C9A48A" strokeWidth="1.6" fill="#2C2924">
        {dentes.map((a) => (
          <rect key={a} x="-3.5" y="-21" width="7" height="8" rx="1" transform={`rotate(${a})`} />
        ))}
        <circle r="15" />
        <circle r="5" fill="none" />
      </g>
      {/* engrenagem pequena, por cima */}
      <g transform="translate(66 46) rotate(12)" stroke="#8A6E4C" strokeWidth="1.4" fill="#2C2924">
        {dentes.map((a) => (
          <rect key={a} x="-2.5" y="-13" width="5" height="5" rx="1" transform={`rotate(${a})`} />
        ))}
        <circle r="9" />
        <circle r="3" fill="none" />
      </g>
      {/* chave de boca deitada, à direita */}
      <g transform="translate(150 50) rotate(-8)" stroke="#C9A48A" strokeWidth="1.6" fill="#2C2924" strokeLinejoin="round">
        <path d="M0 -3 L56 -3 L56 3 L0 3 Z" />
        <path d="M56 -8 a9 9 0 1 1 0 16 l0 -5 l7 0 l0 -6 l-7 0 z" />
        <path d="M0 -7 a8 8 0 1 0 0 14 l0 -4 l-6 0 l0 -6 l6 0 z" />
      </g>
      {/* porca sextavada */}
      <polygon points="214,40 223,45 223,55 214,60 205,55 205,45" transform="translate(0 -3)" stroke="#8A6E4C" strokeWidth="1.4" fill="#2C2924" />
      <circle cx="214" cy="47" r="3.5" stroke="#8A6E4C" strokeWidth="1.2" fill="none" />
      {/* parafuso caído */}
      <g transform="translate(112 52) rotate(-20)" stroke="#8A6E4C" strokeWidth="1.3" fill="#2C2924">
        <rect x="-4" y="-6" width="8" height="5" rx="1" />
        <path d="M-2 -1 L-2 14 L2 14 L2 -1" />
        <path d="M-2 3 L2 5 M-2 7 L2 9 M-2 11 L2 13" fill="none" />
      </g>
      {/* mola */}
      <path d="M86 57 q4 -10 8 0 q4 -10 8 0 q4 -10 8 0" stroke="#5E5750" strokeWidth="1.4" fill="none" transform="translate(-6 -2) rotate(-6 98 52)" />
    </svg>
  );
}

/** Clique com o mouse não deixa o contorno de foco (ele é para quem navega pelo teclado, e continua lá). */
const semFocoNoClique = (e: { preventDefault: () => void }) => e.preventDefault();

function ItemFalha({
  titulo,
  sub,
  aoVivo,
  aberto,
  ligada = false,
  onClick,
  children,
}: {
  titulo: string;
  sub: string;
  aoVivo: boolean;
  aberto: boolean;
  ligada?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`ring-1 transition-colors ${aberto ? 'bg-pessego-500/[0.12] ring-pessego-400' : ligada ? 'ring-[#D9B07A]/60' : 'ring-white/10'}`}>
      <button type="button" aria-expanded={aberto} onClick={onClick} className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-white/5">
        <span className="text-[13.5px] font-semibold text-creme-50">{titulo}</span>
        <span className={`shrink-0 text-[11px] ${ligada ? 'text-[#D9B07A]' : aoVivo ? 'text-[#A9C6A1]' : 'text-cacau-500'}`}>
          {ligada ? '● ligada' : aoVivo ? `● ${sub}` : `○ ${sub}`}
        </span>
      </button>
      {/* Sanfona: a altura vai de 0 ao conteúdo (grid 0fr → 1fr) com um leve esmaecer. Fechada, a parte
          de dentro fica inerte: some do Tab e do leitor de tela. Com "reduzir movimento", sem animação. */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-[260ms] ease-out motion-reduce:transition-none ${aberto ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
        inert={!aberto}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-white/10 px-2.5 pb-3 pt-2.5">{children}</div>
        </div>
      </div>
    </div>
  );
}
