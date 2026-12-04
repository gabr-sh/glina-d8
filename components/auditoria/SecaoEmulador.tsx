'use client';

// Seção 2 · o app real dentro de um celular emulado, lado a lado com o raio-x da arquitetura.
// O iframe abre /app com o mesmo código de sessão: cada toque no app vira um passo no diagrama
// (telas avisadas pelo próprio app) e cada evento do servidor acende a peça correspondente.
// "Expandir" só troca o layout do mesmo elemento (o iframe não recarrega e a jornada continua).

import { useEffect, useMemo, useRef, useState } from 'react';
import { Diagrama } from './Diagrama';
import { acessoDaSessao, marcosDaJornada, passosAoVivo, TELA_APP, type TipoAcesso } from './arquitetura';
import { Sequencia } from './Sequencia';
import { BotaoControle, CabecalhoSecao, Cronometro, IphoneEscalado, Marcos, Registro, useEspacoDisponivel } from './pecas';
import type { AoVivo } from './useAoVivo';
import type { Falha } from './falhas';
import { PainelFalhas, type EstadoPiloto } from './PainelFalhas';

export function SecaoEmulador({ vivo }: { vivo: AoVivo }) {
  const [expandido, setExpandido] = useState(false);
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

  const passos = useMemo(() => passosAoVivo(vivo.painel, vivo.telas), [vivo.painel, vivo.telas]);
  // Último passo com transação na rede (emissão ou resgate) desta sessão.
  const ultimaGravacao = useMemo(() => [...passos].reverse().find((p) => p.link)?.link ?? null, [passos]);
  const marcos = marcosDaJornada(vivo.painel, vivo.telas);
  const telaAtual = vivo.telas[vivo.telas.length - 1];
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
  async function reproduzir(f: Falha | null) {
    if (piloto && piloto.etapa !== 'fim') return;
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
      celular.current?.contentWindow?.postMessage({ fonte: 'glina-palco', comando: 'piloto', pagar }, location.origin);
      setPiloto((p) => p && { ...p, etapa: 'rodando' });
    }, 700);
    return () => clearTimeout(t);
  }, [etapaPiloto, falhaPiloto, respondeu]);

  // Rede fora do ar (de propósito) deixa a compra aguardando para sempre, como deve ser: depois de
  // 75 s o painel encerra o piloto e explica, em vez de ficar "rodando" indefinidamente.
  useEffect(() => {
    if (etapaPiloto !== 'rodando') return;
    const t = setTimeout(
      () => setPiloto((p) => p && p.etapa === 'rodando' ? { ...p, etapa: 'fim', mensagem: 'Pronto: o app ficou aguardando, como deveria. Veja o diagrama.' } : p),
      75_000,
    );
    return () => clearTimeout(t);
  }, [etapaPiloto]);

  // 4. O app avisa quando terminou (recibo, falha na tela ou Pix recusado pelo banco).
  useEffect(() => {
    function aoReceber(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== celular.current?.contentWindow) return;
      const m = e.data as { fonte?: string; estado?: string; mensagem?: string } | undefined;
      if (m?.fonte !== 'glina-piloto' || m.estado !== 'fim') return;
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
  // O diagrama não passa de ~55% da janela: cronômetro, marcos e registro ficam à vista logo abaixo.
  const alturaDiagrama = expandido ? espaco.alturaJanela * 0.5 : Math.min(espaco.alturaJanela * 0.55, 560);
  const alturaRegistro = Math.max(240, alturaCelular - alturaDiagrama - 110);

  return (
    <section id="emulador" className="pt-16">
      <CabecalhoSecao numero="02" rotulo="Por dentro, ao vivo" titulo={<>Use o app real, ou tente quebrar. Veja a arquitetura reagir.</>}>
        Escolha uma falha e toque em Reproduzir ao vivo: o celular compra sozinho, a falha acontece de verdade no servidor e o diagrama mostra onde
        bateu e como o sistema se defendeu. Tudo o que aparece aqui vem do registro desta sessão.
      </CabecalhoSecao>

      <div ref={grade} className={`grade-emulador ${expandido ? 'expandida' : ''} ${foco ? 'foco' : ''}`} data-testid="emulador">
        {/* Barra de controles */}
        <div className="area-barra flex flex-wrap items-center gap-2">
          <BotaoControle onClick={reiniciarSimulacao} titulo="Sessão nova e acesso novo: diagrama, registro e cronômetro do zero">
            {reiniciando ? '… reiniciando' : '↻ Reiniciar simulação'}
          </BotaoControle>
          {/* O mesmo JSON que alimenta o diagrama: pedidos, eventos, webhooks recebidos, caos e custódia. */}
          {vivo.sessao && (
            <BotaoControle href={`/api/painel/${vivo.sessao}`} titulo="Abre o registro bruto desta sessão, direto do servidor">
              {'{ } Ver dados crus ↗'}
            </BotaoControle>
          )}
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
          <JeitosDeEntrar acesso={acesso} />
          <div>
            <div className="mb-2 text-[12px] uppercase tracking-[0.14em] text-cacau-500">Tela agora</div>
            <div className="text-[15px] text-creme-50">{telaAtual ? (TELA_APP[telaAtual.tela]?.titulo ?? telaAtual.tela) : 'Abrindo o app…'}</div>
            {telaAtual && TELA_APP[telaAtual.tela]?.detalhe && <div className="text-[12.5px] text-cacau-300">{TELA_APP[telaAtual.tela]?.detalhe}</div>}
          </div>
          <Marcos marcos={marcos} compacto />
          {vivo.falhaAtiva ? (
            <div className="border-l-2 border-[#D9B07A] pl-3 text-[13px] text-[#D9B07A]">
              Falha ligada: <b>{vivo.falhaAtiva.titulo}</b>. Faça uma compra e veja o diagrama reagir.
              <button type="button" onClick={() => vivo.ligarFalha()} className="mt-1 block text-creme-100 underline">
                Desligar a falha
              </button>
            </div>
          ) : (
            <p className="text-[12.5px] text-cacau-500">Para ver o sistema se defender, escolha uma falha na lista ao lado do celular.</p>
          )}
        </div>

        {/* Falhas: ao lado do celular */}
        <PainelFalhas vivo={vivo} escolhida={escolhida} aoEscolher={setEscolhida} piloto={piloto} aoReproduzir={reproduzir} aoParar={pararPiloto} />

        {/* Celular */}
        <div className="area-celular flex justify-center">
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
        <div className="area-diagrama cartao-palco p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
            <span className="flex items-center gap-3">
              <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Raio-x · sessão {vivo.sessao}</span>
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
            <span className="flex gap-3 text-[11px] text-cacau-500">
              <Legenda cor="#A9C6A1" texto="ok" />
              <Legenda cor="#D9B07A" texto="defesa" />
              <Legenda cor="#E39A80" texto="erro" />
              <Legenda cor="#8FB8D9" texto="blockchain" />
            </span>
          </div>
          {vista === 'mapa' ? (
            <Diagrama passos={passos} rotulo="Raio-x da arquitetura ao vivo" alturaMax={alturaDiagrama} acesso={acesso} />
          ) : (
            <Sequencia passos={passos} alturaMax={alturaDiagrama} />
          )}
          <p className="px-2 pt-1 text-center text-[12px] text-cacau-500">
            O usuário só vê o celular. Todo o resto acontece sem termo técnico na tela.
            {vista === 'mapa' && ' A esteira embaixo ilustra o ritmo da rede; o bloco azul é a sua compra.'}
          </p>
        </div>

        {/* Registro */}
        <div className="area-registro cartao-palco p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Registro passo a passo</span>
            <span className="text-[11px] text-cacau-500">{passos.length} passos</span>
          </div>
          <RegistrosNaRede contrato={vivo.placar?.contratoLink ?? null} ultimaGravacao={ultimaGravacao} rede={vivo.placar?.rede} />
          <Registro passos={passos} alto={expandido ? 9999 : alturaRegistro} />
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
    <span className="flex items-center gap-1">
      <span className="inline-block h-2 w-2" style={{ background: cor }} />
      {texto}
    </span>
  );
}

/** Os dois jeitos de entrar no teste, com o que está em uso nesta sessão destacado. */
function JeitosDeEntrar({ acesso }: { acesso: TipoAcesso | null }) {
  const email = acesso === 'email' || acesso === 'local';
  return (
    <div data-testid="jeitos-de-entrar">
      <div className="mb-1.5 text-[12px] uppercase tracking-[0.14em] text-cacau-500">Como entrar</div>
      <div className="grid grid-cols-2 gap-1.5 text-[12.5px]">
        <div className={`px-2.5 py-2 ring-1 ${acesso === 'passkey' ? 'bg-[#7FA37A]/15 ring-[#A9C6A1]/60' : 'ring-white/10'}`}>
          <div className="font-semibold text-creme-50">🔑 Rosto ou digital</div>
          <div className="text-cacau-300">padrão · a chave nasce e fica no aparelho</div>
        </div>
        <div className={`px-2.5 py-2 ring-1 ${email ? 'bg-[#D9B07A]/15 ring-[#D9B07A]/60' : 'ring-white/10'}`}>
          <div className="font-semibold text-creme-50">✉ E-mail (teste)</div>
          <div className="text-cacau-300">qualquer e-mail · chave no navegador</div>
        </div>
      </div>
      {email && (
        <p className="mt-1.5 text-[12px] leading-snug text-[#D9B07A]">
          Mesmo fluxo e mesma verificação no servidor. A diferença: a chave fica no navegador, sem biometria. Por isso o app usa o rosto no dia a dia.
        </p>
      )}
    </div>
  );
}
