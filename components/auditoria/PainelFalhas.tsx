'use client';

// "Tente quebrar", agora dentro da seção Por dentro, ao lado do celular emulado.
//
// Antes, as falhas tinham seção própria com um diagrama roteirizado (uma animação escrita à mão
// para cada falha). Na mentoria veio a pergunta certa: como provar que aquilo não é só um desenho?
// Agora não há desenho. Escolher uma falha liga a falha DE VERDADE no servidor, só nesta sessão,
// e "Simular falha ao vivo" faz o celular emulado comprar sozinho: o que o diagrama mostra é o que o
// servidor registrou. Cada falha abre embaixo dela mesma, com o botão e uma chave para ligar a falha
// e fazer a compra à mão. "Perdi o celular" tem um ensaio próprio, com dois celulares (o perdido e o
// novo). Só o que não dá para provocar nesta publicação (por exemplo, sem o contrato v2 na rede) ganha
// a animação do roteiro no diagrama, sempre dita como animação, com o teste que prova embaixo.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { destacar, EVENTO_MOSTRAR, rolarAte, type MostrarNoPalco } from '@/components/estilos/destaque';

import { FALHAS, type Falha } from './falhas';
import type { AoVivo } from './useAoVivo';

export type EstadoPiloto = {
  falha: Falha | null;
  etapa: 'reiniciando' | 'ligando' | 'aguardando-app' | 'rodando' | 'fim';
  mensagem?: string;
  /** Sessão de antes do reinício: a falha só é ligada quando a sessão nova já estiver carregada. */
  sessaoAntiga?: string | null;
};

// O nível difícil saiu da lista: fica em destaque no alto da seção (DesafioNivelDificil).
const GRUPOS = ['Pix e webhook', 'Rede', 'Assinatura e acesso'] as const;
const REPO = 'https://github.com/gabr-sh/glina-d8';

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

  // Botão do cabeçalho: sorteia uma falha que roda ao vivo nesta publicação, abre e já começa a
  // simulação; o andamento aparece dentro dela, na lista. Rodando, vira "Parar".
  // Sorteio em "baralho": passa por todas antes de repetir, e nunca repete a última logo em seguida.
  // Fica de fora o "Perdi o celular" (ensaio com dois aparelhos) e o que aqui só existe como animação.
  const baralho = useRef<string[]>([]);
  const ultima = useRef<string | null>(null);
  function sortear(): Falha | null {
    const candidatas = FALHAS.filter((f) => f.grupo !== 'Nível difícil' && aoVivo(f, caps));
    if (!candidatas.length) return null;
    baralho.current = baralho.current.filter((id) => candidatas.some((f) => f.id === id));
    if (!baralho.current.length) {
      const ids = candidatas.map((f) => f.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      if (ids.length > 1 && ids[0] === ultima.current) ids.push(ids.shift()!);
      baralho.current = ids;
    }
    const id = baralho.current.shift()!;
    ultima.current = id;
    return candidatas.find((f) => f.id === id) ?? null;
  }

  /** Rola a lista (só ela, não a página) até a falha, logo abaixo do cabeçalho fixo. */
  function mostrarNaLista(id: string) {
    requestAnimationFrame(() => {
      const painel = document.getElementById('falhas');
      const item = painel?.querySelector<HTMLElement>(`[data-falha="${id}"]`);
      if (!painel || !item) return;
      const cabecalho = painel.querySelector<HTMLElement>('[data-cabecalho-falhas]')?.offsetHeight ?? 0;
      const alvo = painel.scrollTop + item.getBoundingClientRect().top - painel.getBoundingClientRect().top - cabecalho - 12;
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      painel.scrollTo({ top: Math.max(0, alvo), behavior: suave ? 'smooth' : 'auto' });
    });
  }

  // "Ver acontecer" (cartões "Além do que foi pedido"): abre a falha pedida, rola até ela e marca o botão
  // de simular, sem disparar sozinho (quem decide simular é a pessoa).
  const abrirDeFora = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    abrirDeFora.current = (id: string) => {
      const f = FALHAS.find((x) => x.id === id);
      if (!f) return;
      setAberto(f.id);
      aoEscolher(f);
      rolarAte(document.getElementById('falhas'), 'start');
      mostrarNaLista(f.id);
      window.setTimeout(() => {
        const item = document.querySelector(`[data-falha="${f.id}"]`);
        destacar(item?.querySelector('[data-testid="reproduzir-ao-vivo"]') ?? item);
      }, 450);
    };
  });
  useEffect(() => {
    const ao = (e: Event) => {
      const d = (e as CustomEvent<MostrarNoPalco>).detail;
      if (d?.alvo === 'falha') abrirDeFora.current(d.falha);
    };
    window.addEventListener(EVENTO_MOSTRAR, ao);
    return () => window.removeEventListener(EVENTO_MOSTRAR, ao);
  }, []);

  function simularSugerida() {
    if (rodando) {
      aoParar();
      return;
    }
    const f = sortear();
    setAberto(f?.id ?? 'normal');
    aoEscolher(f);
    aoReproduzir(f);
    if (f) mostrarNaLista(f.id);
  }

  // O andamento do piloto aparece dentro do item que ele está reproduzindo.
  const pilotoDe = (f: Falha | null) => !!piloto && (piloto.falha?.id ?? null) === (f?.id ?? null);

  const detalhe = (f: Falha | null, aberta: boolean) => {
    // O conteúdo das falhas fechadas continua montado (para a sanfona animar o fechamento); só a aberta
    // leva os data-testid, para não haver dois botões com o mesmo nome nos testes.
    const id = (t: string) => (aberta ? t : undefined);
    const deste = pilotoDe(f);
    const rodandoAqui = deste && rodando;
    // Animação do roteiro: só nos itens que esta publicação não consegue provocar ao vivo
    // (Perdi o celular e Liquidação atômica sem os contratos v2 na rede). As outras falhas têm só a simulação.
    const botaoAnimacao = (f: Falha) => {
      const tocando = animando?.id === f.id;
      return (
        <button
          type="button"
          onClick={() => aoAnimar(tocando ? null : f)}
          onMouseDown={semFocoNoClique}
          className={`min-h-[44px] px-4 font-display text-[14px] font-semibold ${tocando ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-[#D9B07A] text-tinta hover:bg-[#E3BE8C]'}`}
          data-testid={id('ver-animacao')}
        >
          {tocando ? '■ Parar a animação' : '▶ Ver a animação no diagrama'}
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
    // Perdi o celular: ensaio com dois celulares, o perdido e o novo. Primeiro o resumo em 3 passos
    // (o que a banca precisa entender antes de clicar); o detalhe técnico fica recolhido em "Para conferir".
    if (f?.ensaio) {
      const pode = !!caps?.recuperacao;
      return (
        <div className="flex flex-col gap-3 text-[12.5px] leading-snug text-cacau-300">
          <p className="text-[13px] font-semibold leading-snug text-creme-50">{f.pergunta}</p>
          {f.passos && (
            <ol className="flex flex-col gap-1.5" data-testid={id('ensaio-passos')}>
              {f.passos.map((p, i) => (
                <li key={p} className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-pessego-400/60 font-numero text-[11px] text-pessego-300"
                  >
                    {i + 1}
                  </span>
                  <span className="text-creme-100">{p}</span>
                </li>
              ))}
            </ol>
          )}
          {f.resultado && (
            <p className="flex gap-2 pl-[26px] font-semibold text-[#A9C6A1]">
              <span aria-hidden>→</span>
              <span>{f.resultado}</span>
            </p>
          )}
          {f.garantia && (
            <p className="flex gap-2 border-l-2 border-pessego-500 pl-2 text-creme-100">
              <span aria-hidden>🔒</span>
              <span>{f.garantia}</span>
            </p>
          )}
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
          {!pode && <p className="text-[#D9B07A]">Nesta publicação, só a animação. O ensaio ao vivo roda localmente.</p>}
          {!pode && botaoAnimacao(f)}
          <details className="border-t border-white/10 pt-2">
            <summary className="cursor-pointer select-none text-cacau-500 hover:text-creme-100" data-testid={id('ensaio-conferir')}>
              Para conferir: como funciona, código e testes
            </summary>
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
                    <a
                      href={`${REPO}/blob/main/${arq}`}
                      target="_blank"
                      rel="noreferrer"
                      translate="no"
                      className="break-all font-mono text-[11.5px] text-pessego-300 underline-offset-2 hover:underline"
                    >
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
          {botaoAnimacao(f)}
          {prova(f)}
        </div>
      );
    }
    const ligadaAqui = !!f && vivo.falhaAtiva?.id === f.id;
    return (
      <div className="flex flex-col gap-2.5">
        <p className="text-[13px] font-semibold leading-snug text-creme-50">{f ? f.pergunta : 'A compra completa, do Pix ao recibo, sem nenhuma falha.'}</p>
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
        {deste && piloto && (
          <p className="text-[12.5px] leading-snug text-[#D9B07A]" aria-live="polite" data-testid={id('piloto-estado')}>
            {piloto.mensagem ?? TEXTO_ETAPA[piloto.etapa]}
          </p>
        )}
      </div>
    );
  };

  return (
    <div id="falhas" className="rolagem-creme area-falhas cartao-palco flex scroll-mt-24 flex-col gap-3 p-4" data-testid="painel-caos" data-tour="falhas">
      {/* Cabeçalho fixo no topo do painel (a lista rola por baixo dele): o nome da ação, os três passos e
          um botão que já faz a primeira simulação, para quem chega sem saber por onde começar.
          -top-4: gruda na borda real do painel (que tem 16 px de margem interna); com top-0 sobrava uma
          faixa aberta em cima, por onde aparecia a lista passando. A sombra marca a lista indo por baixo. */}
      <div data-cabecalho-falhas className="sticky -top-4 z-10 -mx-4 -mt-4 flex flex-col gap-3 border-b border-white/10 bg-[#322f2a] px-4 pb-4 pt-4 shadow-[0_10px_14px_-10px_rgba(0,0,0,0.7)] [.expandida_&]:bg-[#22201c]">
        <h3 className="font-display text-[19px] font-semibold leading-tight text-creme-50">Simule uma falha</h3>
        <ol className="flex flex-col gap-1.5 text-[12.5px] leading-snug text-cacau-300">
          {['Toque numa falha da lista ou simule uma falha aleatória no botão.', 'Toque em ▶ Simular falha ao vivo.', 'Veja o diagrama e o registro reagirem.'].map((t, k) => (
            <li key={t} className="flex items-start gap-2">
              <span className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ring-1 ring-[#D9B07A]/60 font-numero text-[11px] text-[#D9B07A]" aria-hidden>
                {k + 1}
              </span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={simularSugerida}
          onMouseDown={semFocoNoClique}
          className={`min-h-[46px] px-4 font-display text-[15px] font-semibold ${rodando ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-[#D9B07A] text-tinta hover:bg-[#E3BE8C]'}`}
          data-testid="simular-sugerida"
        >
          {rodando ? '■ Parar a simulação' : '▶ Simular uma falha aleatória'}
        </button>
        {!rodando && <p className="-mt-1 text-[11.5px] leading-snug text-cacau-500">Cada toque sorteia uma falha diferente.</p>}
      </div>

      <div className="flex flex-col gap-3" aria-label="Falhas para testar">
        {/* A jornada normal ganha um título de grupo como as falhas, para não parecer presa sob o cabeçalho. */}
        <div className="flex flex-col gap-1">
          <div className="pt-1.5 text-[12px] uppercase tracking-[0.12em] text-cacau-500">Para começar</div>
          <ItemFalha titulo="Jornada normal" sub="sem falha" aoVivo aberto={aberto === 'normal'} onClick={() => alternar('normal', null)}>
            {detalhe(null, aberto === 'normal')}
          </ItemFalha>
        </div>
        {GRUPOS.map((g) => (
          <div key={g} className="flex flex-col gap-2">
            <div className="pt-1.5 text-[12px] uppercase tracking-[0.12em] text-cacau-500">{g}</div>
            {FALHAS.filter((f) => f.grupo === g).map((f) => (
              <ItemFalha
                key={f.id}
                id={f.id}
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
        {/* Atalho para o nível difícil, que agora fica no alto da seção. */}
        <div className="flex flex-col gap-2">
          <div className="pt-1.5 text-[12px] uppercase tracking-[0.12em] text-cacau-500">Nível difícil</div>
          <button
            type="button"
            onClick={() => {
              const alvo = document.querySelector('[data-testid="desafio-nivel-dificil"]');
              rolarAte(alvo, 'center');
              destacar(alvo);
            }}
            className="px-3 py-2.5 text-left text-[13px] leading-snug text-[#D9B07A] ring-1 ring-[#D9B07A]/40 hover:bg-white/5"
            data-testid="ir-nivel-dificil"
          >
            ↑ Perdi o celular e Liquidação atômica estão em destaque na barra acima
          </button>
        </div>
      </div>

    </div>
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
  id,
}: {
  id?: string;
  titulo: string;
  sub: string;
  aoVivo: boolean;
  aberto: boolean;
  ligada?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div data-falha={id} className={`ring-1 transition-colors ${aberto ? 'bg-pessego-500/[0.12] ring-pessego-400' : ligada ? 'ring-[#D9B07A]/60' : 'ring-white/10'}`}>
      {/* Cartão: nome em cima (usa a largura toda, quebra menos) e a situação embaixo. Tamanhos em px:
          a coluna da lista já é travada em 240–280 px, então o cartão fica igual em qualquer tela. */}
      <button type="button" aria-expanded={aberto} onClick={onClick} className="flex w-full flex-col items-start gap-0.5 px-3 py-2.5 text-left hover:bg-white/5">
        <span className="text-[15px] font-semibold leading-snug text-creme-50">{titulo}</span>
        <span className={`text-[12px] ${ligada ? 'text-[#D9B07A]' : aoVivo ? 'text-[#A9C6A1]' : 'text-cacau-500'}`}>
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
          <div className="border-t border-white/10 px-3 pb-3 pt-2.5">{children}</div>
        </div>
      </div>
    </div>
  );
}
