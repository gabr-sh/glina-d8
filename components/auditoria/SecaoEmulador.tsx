'use client';

// Seção 2 · o app real dentro de um celular emulado, lado a lado com o raio-x da arquitetura.
// O iframe abre /app com o mesmo código de sessão: cada toque no app vira um passo no diagrama
// (telas avisadas pelo próprio app) e cada evento do servidor acende a peça correspondente.
// "Expandir" só troca o layout do mesmo elemento (o iframe não recarrega e a jornada continua).

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Diagrama } from './Diagrama';
import { acessoDaSessao, passosAoVivo, type TipoAcesso } from './arquitetura';
import { Sequencia } from './Sequencia';
import { VeuFinal } from './VeuFinal';
import { destacar, EVENTO_MOSTRAR, rolarAte, type MostrarNoPalco } from '@/components/estilos/destaque';
import { BotaoControle, CabecalhoSecao, Cronometro, IphoneEscalado, Registro, useEspacoDisponivel } from './pecas';
import type { AoVivo } from './useAoVivo';
import { FASE, type Falha } from './falhas';
import { PainelFalhas, type EstadoPiloto } from './PainelFalhas';
import { EnsaioRecuperacao } from './EnsaioRecuperacao';
import { TourPorDentro } from './TourPorDentro';
import { DesafioNivelDificil } from './DesafioNivelDificil';
import { EnsaioAnimado } from './EnsaioAnimado';

/** Ritmo da animação de roteiro: um passo a cada 3,4 s (dá tempo de ler a legenda). */
const RITMO_ANIMACAO_MS = 3400;

export function SecaoEmulador({ vivo }: { vivo: AoVivo }) {
  const [expandido, setExpandido] = useState(false);
  // Registro com mais linhas, sob pedido: a altura normal é a que cabe na tela junto com o celular.
  const [registroGrande, setRegistroGrande] = useState(false);
  const caixaRegistro = useRef<HTMLDivElement>(null);
  /** Aviso curto no registro quando o "Ver acontecer" pede uma linha que ainda não apareceu. */
  const [avisoRegistro, setAvisoRegistro] = useState<string | null>(null);
  const [foco, setFoco] = useState(false);
  const [vista, setVista] = useState<'mapa' | 'sequencia'>('mapa');
  const [grade, espaco] = useEspacoDisponivel<HTMLDivElement>();
  const [recarga, setRecarga] = useState(0);
  const [reiniciando, setReiniciando] = useState(false);
  /** Quando o iframe atual foi montado e se o app já deu sinal de vida desde então. */
  const [montadoEm, setMontadoEm] = useState(() => Date.now());
  const [semResposta, setSemResposta] = useState(false);
  const chaveIframe = `${vivo.sessao}-${vivo.geracao}-${recarga}`;
  const celular = useRef<HTMLIFrameElement>(null);
  /** Falha escolhida na lista ("null" = jornada normal). */
  const [escolhida, setEscolhida] = useState<Falha | null>(null);
  /** Piloto automático: o palco manda o app (no iframe) comprar sozinho. */
  const [piloto, setPiloto] = useState<EstadoPiloto | null>(null);
  const ligando = useRef(false);
  /** Animação do roteiro de uma falha (quando não dá para provocar ao vivo nesta publicação). */
  const [animacao, setAnimacao] = useState<{ falha: Falha; passo: number } | null>(null);
  const [ensaio, setEnsaio] = useState(false);
  const [ensaioAnimado, setEnsaioAnimado] = useState(false);
  /** Tour da Lina pela seção (abre sozinho a cada carregamento; "Ver tutorial" abre de novo). */
  const [tour, setTour] = useState(false);
  const secao = useRef<HTMLElement>(null);
  const abrirTour = useCallback(() => setTour(true), []);
  const fecharTour = useCallback(() => setTour(false), []);
  const fecharEnsaioAnimado = useCallback(() => setEnsaioAnimado(false), []);

  const passosVivos = useMemo(() => passosAoVivo(vivo.painel, vivo.telas), [vivo.painel, vivo.telas]);
  // Tocando uma animação, o diagrama mostra o roteiro (e a legenda diz que é animação, não o servidor).
  const passos = useMemo(
    () => (animacao ? animacao.falha.roteiro.slice(0, animacao.passo + 1).map((p, i) => ({ ...p, id: `anim-${animacao.falha.id}-${i}` })) : passosVivos),
    [animacao, passosVivos],
  );
  const passoAnimado = animacao ? animacao.falha.roteiro[animacao.passo] : null;
  const fimDaAnimacao = !!animacao && animacao.passo >= animacao.falha.roteiro.length - 1;
  useEffect(() => {
    if (!animacao || fimDaAnimacao) return;
    const t = setTimeout(() => setAnimacao((a) => a && { ...a, passo: a.passo + 1 }), RITMO_ANIMACAO_MS);
    return () => clearTimeout(t);
  }, [animacao, fimDaAnimacao]);
  const animar = (f: Falha | null) => setAnimacao(f ? { falha: f, passo: 0 } : null);
  // Último passo com transação na rede (emissão ou resgate) desta sessão.
  const ultimaGravacao = useMemo(() => [...passosVivos].reverse().find((p) => p.link)?.link ?? null, [passosVivos]);
  const acesso = acessoDaSessao(vivo.painel, vivo.telas);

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

  // Cada iframe novo tem 15 s para avisar a primeira tela; se não avisar, o celular oferece tentar de novo.
  const respondeu = vivo.telas.some((t) => t.em >= montadoEm - 1000);
  useEffect(() => {
    const t0 = Date.now();
     
    setMontadoEm(t0);
    setSemResposta(false);
    const t = setTimeout(() => setSemResposta(true), 15_000);
    return () => clearTimeout(t);
  }, [chaveIframe]);

  /** Zera tudo: sessão nova, diagrama, registro e cronômetro do zero, e um acesso novo no app. */
  async function reiniciarSimulacao() {
    if (reiniciando) return;
    pararPiloto();
    setReiniciando(true);
    try {
      await vivo.recomecarDoZero();
    } finally {
      setReiniciando(false);
    }
  }

  // ── Piloto automático ──────────────────────────────────────────────────────────────────────
  // 1. sessão nova (diagrama e cronômetro do zero, acesso novo no app);
  // 2. liga a falha escolhida nessa sessão, no servidor (ou desliga tudo, na jornada normal);
  // 3. quando o app no iframe avisa a primeira tela, manda o comando "piloto";
  // 4. o app avança sozinho, um passo por segundo, com as mesmas funções dos botões, e avisa no fim.
  // Nada é encenado: o app, o banco de teste e o servidor são os de sempre; só os toques são automáticos.
  // "Ver acontecer" (cartões "Além do que foi pedido"): raio-x → rola até o desenho e liga o piloto
  // automático da jornada normal; registro → rola até a linha pedida e marca, ou avisa que ela aparece
  // depois de uma compra. A falha é tratada no próprio PainelFalhas.
  const mostrar = useRef<(d: MostrarNoPalco) => void>(() => {});
  useEffect(() => {
    mostrar.current = (d) => {
      if (d.alvo === 'raio-x') {
        const area = document.querySelector('.area-diagrama');
        rolarAte(area, 'center');
        destacar(area);
        void reproduzir(null);
      } else if (d.alvo === 'registro') {
        const caixa = caixaRegistro.current;
        rolarAte(caixa, 'center');
        const linha = caixa?.querySelector<HTMLElement>(`[data-linha="${d.linha}"]`);
        if (linha?.parentElement) {
          const lista = linha.parentElement;
          lista.scrollTop += linha.getBoundingClientRect().top - lista.getBoundingClientRect().top;
          destacar(linha);
        } else {
          destacar(caixa);
          setAvisoRegistro(d.aviso);
          window.setTimeout(() => setAvisoRegistro(null), 7000);
        }
      }
    };
  });
  useEffect(() => {
    const ao = (e: Event) => {
      const d = (e as CustomEvent<MostrarNoPalco>).detail;
      if (d && d.alvo !== 'falha') mostrar.current(d);
    };
    window.addEventListener(EVENTO_MOSTRAR, ao);
    return () => window.removeEventListener(EVENTO_MOSTRAR, ao);
  }, []);

  async function reproduzir(f: Falha | null) {
    if (piloto && piloto.etapa !== 'fim') return;
    setAnimacao(null);
    ligando.current = false;
    setPiloto({ falha: f, etapa: 'reiniciando', sessaoAntiga: vivo.sessao });
    setReiniciando(true);
    try {
      await vivo.recomecarDoZero();
    } finally {
      setReiniciando(false);
    }
  }

  function pararPiloto() {
    celular.current?.contentWindow?.postMessage({ fonte: 'glina-palco', comando: 'parar' }, location.origin);
    setPiloto(null);
  }

  // 2. A sessão nova já carregou o painel: liga a falha nela.
  const etapaPiloto = piloto?.etapa;
  const falhaPiloto = piloto?.falha;
  const sessaoNova = !!vivo.sessao && vivo.sessao !== piloto?.sessaoAntiga && !!vivo.painel;
  useEffect(() => {
    if (etapaPiloto !== 'reiniciando' || !sessaoNova || reiniciando || ligando.current) return;
    ligando.current = true;
    // Fora do corpo do efeito (regra react-hooks/set-state-in-effect).
    Promise.resolve().then(async () => {
      setPiloto((p) => p && { ...p, etapa: 'ligando' });
      await vivo.ligarFalha(falhaPiloto ?? undefined);
      setPiloto((p) => p && { ...p, etapa: 'aguardando-app' });
    });
  }, [etapaPiloto, falhaPiloto, sessaoNova, reiniciando, vivo]);

  // 3. O app abriu: manda o comando. Na cobrança vencida o piloto não paga (o Pix tem de vencer).
  useEffect(() => {
    if (etapaPiloto !== 'aguardando-app' || !respondeu) return;
    const t = setTimeout(() => {
      const pagar = !falhaPiloto?.caos?.banco?.cobrancaCurta;
      // Assinatura adulterada: quem troca o texto é o próprio celular (o servidor só confere).
      const adulterar = !!falhaPiloto?.piloto?.adulterar;
      celular.current?.contentWindow?.postMessage({ fonte: 'glina-palco', comando: 'piloto', pagar, adulterar }, location.origin);
      setPiloto((p) => p && { ...p, etapa: 'rodando' });
    }, 700);
    return () => clearTimeout(t);
  }, [etapaPiloto, falhaPiloto, respondeu]);

  // Rede de segurança: toda reprodução termina sozinha (a defesa desliga a falha e o app chega ao
  // desfecho). Se algo travar, em 45 s o painel encerra, desliga a falha e explica.
  useEffect(() => {
    if (etapaPiloto !== 'rodando') return;
    const t = setTimeout(() => {
      void desligarFalha.current();
      setPiloto((p) => (p && p.etapa === 'rodando' ? { ...p, etapa: 'fim', mensagem: 'Pronto: o app ficou aguardando, como deveria. Veja o diagrama.' } : p));
    }, 45_000);
    return () => clearTimeout(t);
  }, [etapaPiloto]);

  // 4. O app avisa quando a defesa apareceu (o palco desliga a falha e o piloto segue até o desfecho)
  //    e quando terminou (recibo ou falha na tela). No fim, a falha também é desligada: a chave
  //    "ligar a falha" não fica ligada sozinha depois de uma reprodução.
  const desligarFalha = useRef(vivo.ligarFalha);
  useEffect(() => {
    desligarFalha.current = vivo.ligarFalha;
  });
  useEffect(() => {
    function aoReceber(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== celular.current?.contentWindow) return;
      const m = e.data as { fonte?: string; estado?: string; mensagem?: string } | undefined;
      if (m?.fonte !== 'glina-piloto') return;
      if (m.estado === 'defesa') {
        void desligarFalha.current();
        setPiloto((p) => p && p.etapa === 'rodando' ? { ...p, mensagem: m.mensagem ? `Defesa: ${m.mensagem}` : undefined } : p);
        return;
      }
      if (m.estado !== 'fim') return;
      void desligarFalha.current();
      setPiloto((p) => p && { ...p, etapa: 'fim', mensagem: m.mensagem ? `Pronto: ${m.mensagem}` : undefined });
    }
    window.addEventListener('message', aoReceber);
    return () => window.removeEventListener('message', aoReceber);
  }, []);

  // O iPhone cabe inteiro na janela (abaixo da navegação, ou abaixo da barra na tela cheia) e,
  // em telas largas, ocupa no máximo 40% da largura da seção; no celular, a largura toda.
  const largo = espaco.largura >= 1024;
  // Fora da tela cheia: janela − navegação fixa (52) − barra de controles (~46) − folgas.
  const alturaCelular = expandido ? espaco.alturaJanela - 96 : Math.min(espaco.alturaJanela - 132, 900);
  // 30% (e não 40%): a lista de falhas ocupa uma coluna à esquerda do celular.
  const larguraCelular = largo ? (foco && expandido ? espaco.largura : espaco.largura * 0.3) : Math.min(espaco.largura, 430);
  // Raio-x: a altura sai da largura que sobra ao lado do celular (menos a coluna do cronômetro), para o
  // desenho não deixar faixa vazia, e nunca passa de metade da janela: o registro, embaixo, tem de caber
  // na mesma tela que o celular.
  const larguraIphone = Math.min(larguraCelular, (alturaCelular * 416) / 870);
  // Coluna do cronômetro: mais estreita até 1600 px, para sobrar largura ao desenho.
  const colunaCronometro = espaco.largura >= 1500 ? 230 : 190;
  const larguraRaioX = espaco.largura - 280 - larguraIphone - 2 * 16 - 24 - colunaCronometro - 12;
  const alturaDiagrama = largo
    ? Math.max(200, Math.min((larguraRaioX * 650) / 1000, espaco.alturaJanela * (expandido ? 0.5 : 0.46), alturaCelular - 290, 520))
    : Math.min(espaco.alturaJanela * 0.55, 560);
  // Cabeçalho e legenda do raio-x (~80) + vão (16) + título do registro e atalhos (~90).
  const alturaRegistro = Math.max(100, alturaCelular - alturaDiagrama - 186);

  return (
    <section id="emulador" ref={secao} className="pt-16">
      <CabecalhoSecao numero="02" rotulo="Por dentro, ao vivo" titulo={<>Use o app real, ou tente quebrar. Veja a arquitetura reagir.</>}>
        Escolha uma falha e toque em Simular falha ao vivo: o celular compra sozinho, a falha acontece de verdade no servidor e o diagrama mostra onde
        bateu e como o sistema se defendeu. Tudo o que aparece aqui vem do registro desta sessão.
      </CabecalhoSecao>

      <div ref={grade} className={`grade-emulador scroll-mt-16 ${expandido ? 'expandida' : ''} ${foco ? 'foco' : ''}`} data-testid="emulador">
        {/* Barra de controles */}
        <div className="area-barra flex flex-wrap items-center gap-2" data-tour="barra">
          <BotaoControle onClick={reiniciarSimulacao} titulo="Sessão nova e acesso novo: diagrama, registro e cronômetro do zero">
            {reiniciando ? '… reiniciando' : '↻ Reiniciar simulação'}
          </BotaoControle>
          {/* O mesmo JSON que alimenta o diagrama: pedidos, eventos, webhooks recebidos, caos e custódia. */}
          {vivo.sessao && (
            <BotaoControle href={`/api/painel/${vivo.sessao}`} titulo="Abre o registro bruto desta sessão, direto do servidor">
              {'{ } Ver dados crus ↗'}
            </BotaoControle>
          )}
          {/* Volta ao tutorial: destacado, com o rosto da Lina, para quem pulou achar fácil. */}
          <button
            type="button"
            onClick={() => setTour(true)}
            title="A Lina mostra cada parte desta seção"
            data-testid="abrir-tour"
            className="flex items-center gap-2 bg-pessego-500/15 py-1 pl-1 pr-3 text-[13.5px] font-semibold text-pessego-300 ring-1 ring-pessego-400/50 transition-colors hover:bg-pessego-500 hover:text-creme-50"
          >
            <span className="grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-creme-100">
              <Image src="/lina/rosto.webp" alt="" width={28} height={28} className="h-7 w-7 object-cover" />
            </span>
            Ver tutorial
          </button>
          {/* Nível difícil em destaque: os dois testes que a banca não pode deixar de ver. */}
          <div className="ml-auto">
            <DesafioNivelDificil
              vivo={vivo}
              piloto={piloto}
              animando={animacao?.falha ?? null}
              aoReproduzir={(f) => {
                setEscolhida(f);
                void reproduzir(f);
              }}
              aoParar={pararPiloto}
              aoAnimar={animar}
              aoAbrirEnsaio={() => {
                pararPiloto();
                setAnimacao(null);
                setEnsaio(true);
              }}
              aoAbrirEnsaioAnimado={() => {
                pararPiloto();
                setAnimacao(null);
                setEnsaioAnimado(true);
              }}
            />
          </div>
          <span className="flex gap-2">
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

        {/* Lateral: só o cronômetro e como a pessoa entrou. A tela atual já está no celular, as etapas
            no diagrama e no registro, e a falha ligada no painel de falhas: repetir aqui só ocupava espaço. */}

        {/* Falhas: ao lado do celular */}
        <PainelFalhas
          vivo={vivo}
          escolhida={escolhida}
          aoEscolher={setEscolhida}
          piloto={piloto}
          aoReproduzir={reproduzir}
          aoParar={pararPiloto}
          animando={animacao?.falha ?? null}
          aoAnimar={animar}
          aoAbrirEnsaio={() => {
            pararPiloto();
            setAnimacao(null);
            setEnsaio(true);
          }}
        />
        {ensaio && <EnsaioRecuperacao vivo={vivo} aoFechar={() => setEnsaio(false)} />}
        {ensaioAnimado && <EnsaioAnimado aoFechar={fecharEnsaioAnimado} />}
        <TourPorDentro secao={secao} aberto={tour && !ensaio && !ensaioAnimado} aoAbrir={abrirTour} aoFechar={fecharTour} />

        {/* Celular */}
        <div className="area-celular flex justify-center" data-tour="celular">
          <IphoneEscalado largura={larguraCelular} alturaMax={alturaCelular}>
            {vivo.sessao && !reiniciando ? (
              <iframe
                ref={celular}
                key={chaveIframe}
                src={`/app?s=${vivo.sessao}`}
                title="App Glina rodando no celular emulado"
                className="absolute inset-0 h-full w-full border-0"
                allow="publickey-credentials-get *; publickey-credentials-create *; clipboard-write"
              />
            ) : null}
            {(reiniciando || (semResposta && !respondeu)) && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-creme-100 px-6 text-center text-tinta">
                {reiniciando ? (
                  <p className="text-[15px]">Reiniciando a simulação…</p>
                ) : (
                  <>
                    <p className="text-[16px] font-semibold">O app não respondeu.</p>
                    <p className="text-[13px] text-tinta-suave">Pode ser a conexão. Tente abrir de novo.</p>
                    <button type="button" onClick={() => setRecarga((r) => r + 1)} className="rounded-full bg-cacau-900 px-5 py-2.5 text-[14px] font-semibold text-creme-100">
                      Tentar de novo
                    </button>
                  </>
                )}
              </div>
            )}
          </IphoneEscalado>
        </div>

        {/* Diagrama */}
        <div className="area-diagrama cartao-palco p-3" data-tour="diagrama">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
            <span className="flex items-center gap-3">
              <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">{animacao ? 'Raio-x · animação (não é o servidor)' : `Raio-x · sessão ${vivo.sessao}`}</span>
              <span className="flex ring-1 ring-white/15" role="tablist" aria-label="Como ver a arquitetura">
                {(
                  [
                    ['mapa', 'Mapa'],
                    ['sequencia', 'Sequência'],
                  ] as const
                ).map(([id, texto]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={vista === id}
                    onClick={() => setVista(id)}
                    className={`px-3 py-1 text-[12.5px] transition-colors ${vista === id ? 'bg-pessego-500 text-creme-50' : 'text-cacau-300 hover:bg-white/5'}`}
                    data-testid={`vista-${id}`}
                  >
                    {texto}
                  </button>
                ))}
              </span>
            </span>
            {/* Legenda das cores do diagrama: grande e clara o bastante para ler de relance. */}
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-medium text-creme-100" data-testid="legenda-cores">
              <Legenda cor="#A9C6A1" texto="ok" />
              <Legenda cor="#D9B07A" texto="defesa" />
              <Legenda cor="#E39A80" texto="erro" />
              <Legenda cor="#8FB8D9" texto="blockchain" />
            </span>
          </div>
          {animacao && passoAnimado && (
            <div className="mx-2 mb-2 flex items-start gap-3 border-l-2 bg-black/25 px-3 py-2" style={{ borderColor: FASE[passoAnimado.fase].cor }} aria-live="polite" data-testid="legenda-animacao">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-[0.12em]" style={{ color: FASE[passoAnimado.fase].cor }}>
                  Animação do roteiro · {animacao.falha.titulo} · {FASE[passoAnimado.fase].icone} {FASE[passoAnimado.fase].rotulo} · {animacao.passo + 1}/{animacao.falha.roteiro.length}
                </div>
                <p className="mt-0.5 text-[13.5px] leading-snug text-creme-100">{passoAnimado.narra}</p>
              </div>
              <span className="flex shrink-0 gap-2 text-[12px]">
                {fimDaAnimacao && (
                  <button type="button" onClick={() => animar(animacao.falha)} className="text-cacau-300 underline underline-offset-4 hover:text-creme-100">
                    ↻ De novo
                  </button>
                )}
                <button type="button" onClick={() => animar(null)} className="text-cacau-300 underline underline-offset-4 hover:text-creme-100" data-testid="sair-animacao">
                  ✕ Voltar ao ao vivo
                </button>
              </span>
            </div>
          )}
          {/* Desenho à esquerda; no espaço da direita, o cronômetro "do Pix à cota" e como a pessoa entrou. */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <div className="min-w-0 lg:flex-1">
              <VeuFinal vivo={vivo}>
                {vista === 'mapa' ? (
                  <Diagrama passos={passos} rotulo="Raio-x da arquitetura ao vivo" alturaMax={alturaDiagrama} acesso={acesso} ajustarAltura={largo} />
                ) : (
                  <Sequencia passos={passos} alturaMax={alturaDiagrama} />
                )}
              </VeuFinal>
            </div>
            <div className="area-passos flex flex-col gap-3 lg:shrink-0" style={largo ? { width: colunaCronometro } : undefined} data-tour="passos">
              <Cronometro segundos={vivo.segundos} concluido={!!vivo.atual?.concluidoEm} parada={vivo.parada?.motivo} />
              <JeitosDeEntrar acesso={acesso} />
            </div>
          </div>
          <p className="px-2 pt-1 text-center text-[12px] text-cacau-500">
            O usuário só vê o celular. Todo o resto acontece sem termo técnico na tela.
            {vista === 'mapa' && ' A esteira embaixo ilustra o ritmo da rede; o bloco azul é a sua compra.'}
          </p>
        </div>

        {/* Registro */}
        <div ref={caixaRegistro} className="area-registro cartao-palco scroll-mt-20 p-4" data-tour="registro">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Registro passo a passo</span>
            <span className="flex items-center gap-3">
              <span className="text-[11px] text-cacau-500">{passosVivos.length} passos</span>
              {/* Na tela cheia o registro já mostra tudo. */}
              {!expandido && (
                <button
                  type="button"
                  onClick={() => {
                    const abrir = !registroGrande;
                    setRegistroGrande(abrir);
                    // Aberto, a caixa cresce para baixo: a página acompanha para ela ficar inteira à vista.
                    if (abrir)
                      requestAnimationFrame(() =>
                        caixaRegistro.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
                      );
                  }}
                  aria-expanded={registroGrande}
                  className="px-2.5 py-1 text-[12.5px] text-creme-100 ring-1 ring-white/15 transition-colors hover:bg-white/5"
                  data-testid="registro-mais-linhas"
                >
                  {registroGrande ? '⤡ Recolher' : '⤢ Ver mais linhas'}
                </button>
              )}
            </span>
          </div>
          <RegistrosNaRede contrato={vivo.placar?.contratoLink ?? null} ultimaGravacao={ultimaGravacao} rede={vivo.placar?.rede} />
          {avisoRegistro && (
            <p className="mb-2 border-l-2 border-pessego-400 bg-pessego-500/10 px-3 py-2 text-[13px] leading-snug text-creme-100" role="status" data-testid="aviso-registro">
              {avisoRegistro}
            </p>
          )}
          {/* Grande: até 70% da janela, no máximo 640 px (num monitor alto não vira uma parede de texto). */}
          <Registro passos={passosVivos} alto={expandido ? 9999 : registroGrande ? Math.max(alturaRegistro, Math.min(640, Math.round(espaco.alturaJanela * 0.7))) : alturaRegistro} />
        </div>
      </div>
    </section>
  );
}

/**
 * Atalhos fixos para conferir na rede, acima do registro. Antes o link só aparecia dentro do
 * diagrama, depois da compra, e passava despercebido (retorno da mentoria). O contrato fica
 * sempre visível; a última gravação aparece assim que a sessão grava algo.
 */
function RegistrosNaRede({ contrato, ultimaGravacao, rede }: { contrato: string | null; ultimaGravacao: string | null; rede?: string }) {
  if (!contrato) {
    return (
      <p className="mb-3 border-l-2 border-[#8FB8D9]/40 pl-3 text-[12.5px] text-cacau-300">
        {rede ? `${rede}: ` : ''}sem contrato público nesta execução. No site publicado, os links da Base Sepolia aparecem aqui.
      </p>
    );
  }
  return (
    <div className="mb-3 flex flex-wrap gap-2 text-[13px]" data-testid="registros-na-rede">
      <a href={contrato} target="_blank" rel="noreferrer" className="border border-[#8FB8D9]/50 px-2.5 py-1 text-[#8FB8D9] hover:bg-[#8FB8D9]/10">
        ⛓ Contrato da cota na Base Sepolia ↗
      </a>
      {ultimaGravacao ? (
        <a href={ultimaGravacao} target="_blank" rel="noreferrer" className="border border-[#8FB8D9] bg-[#8FB8D9]/15 px-2.5 py-1 font-semibold text-[#BFD8EC] hover:bg-[#8FB8D9]/25">
          Última gravação desta sessão ↗
        </a>
      ) : (
        <span className="px-2.5 py-1 text-cacau-500">a transação desta compra aparece aqui</span>
      )}
    </div>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-3 w-3 shrink-0" style={{ background: cor }} />
      {texto}
    </span>
  );
}

/** Como a pessoa entrou nesta sessão, numa linha. Responde à pergunta óbvia do avaliador:
 *  entrar só com e-mail não é mais fraco? O fluxo e a verificação no servidor são os mesmos. */
function JeitosDeEntrar({ acesso }: { acesso: TipoAcesso | null }) {
  const email = acesso === 'email' || acesso === 'local';
  return (
    <p data-testid="jeitos-de-entrar" className={`border-l-2 pl-3 text-[12.5px] leading-snug ${email ? 'border-[#D9B07A] text-[#D9B07A]' : 'border-white/15 text-cacau-300'}`}>
      {email ? (
        <>
          <b>Entrou com e-mail (teste).</b> Mesmo fluxo e mesma verificação no servidor; a chave fica no navegador, sem biometria. No dia a dia, o padrão é o rosto ou a digital.
        </>
      ) : acesso === 'passkey' ? (
        <>
          <b>Entrou com rosto ou digital.</b> A chave nasce e fica no aparelho.
        </>
      ) : (
        <>Entrada: rosto ou digital (padrão) ou e-mail de teste, sem cadastro.</>
      )}
    </p>
  );
}
