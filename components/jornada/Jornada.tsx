'use client';

// A jornada de compra no celular. Linguagem comum do começo ao fim; a parte técnica existe,
// mas só dentro de "Detalhes técnicos".

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Hex } from 'viem';
import { Lina, AvatarLina, FalaDaLina } from '@/components/Lina';
import { Qr } from '@/components/Qr';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';
import { escalaCotas, linhasDasCotas, Hachuras, LogoGlina, Numero, ReguaSegundos, SimboloGlina, TresBarras } from '@/components/linha';
import { HachurasDePontos } from '@/components/Particulas';
import { IntroGlina } from '@/components/IntroGlina';
import { Moldura, BaseEscura, Etapas, Titulo, Aviso, Linha, Carregando, Passo, Cronometro } from './pecas';
import { BancoFicticio } from './BancoFicticio';
import { transicionar, type Direcao } from './transicao';
import {
  assinar,
  biometriaDisponivel,
  criarAcessoComBiometria,
  criarAcessoSemBiometria,
  entrar,
  postar,
  ErroApi,
} from '@/lib/cliente/acesso';
import { navegadorEmbutidoQueBloqueia } from '@/lib/cliente/navegador';
import {
  calcularPrevia,
  formatarCambio,
  formatarCotas,
  formatarDolares,
  formatarReais,
  reaisParaCentavos,
  MICRO,
  VALOR_MAXIMO_CENTAVOS,
  VALOR_MINIMO_CENTAVOS,
  type Previa,
} from '@/lib/dinheiro';
import type { VisaoPedido } from '@/lib/servicos/pedidos';

type Etapa = 'carregando' | 'abertura' | 'slides' | 'inicio' | 'criando' | 'sem-biometria' | 'valor' | 'confirmar' | 'pix' | 'acompanhando' | 'recibo' | 'falha';

type PedidoCriado = {
  id: string;
  codigo: string;
  texto: string;
  desafio: { id: string; desafio: Hex };
  previa: { cotasMicro: number; linhas: { rotulo: string; valor: string }[]; cotas: string; valorCota: string; cenario: string };
};

const CHAVE_INICIO = 'glina-inicio-jornada';
const VALORES_RAPIDOS = [50_000, 100_000, 500_000];
const ULTIMO_SLIDE = 2;

export function Jornada() {
  const router = useRouter();
  const params = useSearchParams();
  const sessao = params.get('s');

  const [etapa, setEtapa] = useState<Etapa>('carregando');
  const [inicio, setInicio] = useState<number | null>(null);
  const [voltouAgora, setVoltouAgora] = useState(false);
  const [valorTexto, setValorTexto] = useState('1.000');
  const [pedido, setPedido] = useState<PedidoCriado | null>(null);
  const [visao, setVisao] = useState<VisaoPedido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [bancoAberto, setBancoAberto] = useState(false);
  const [temBiometria, setTemBiometria] = useState<boolean | null>(null);
  const [slide, setSlide] = useState(0);
  const [carenciaSegundos, setCarenciaSegundos] = useState<number | null>(null);
  const [copiado, setCopiado] = useState(false);
  const fimRef = useRef<number | null>(null);

  /** Troca de tela com transição. Toda troca limpa o aviso da tela anterior. */
  const irPara = useCallback((nova: Etapa, direcao: Direcao = 'frente') => {
    setErro(null);
    transicionar(() => setEtapa(nova), direcao);
  }, []);

  // A intro e a consulta da sessão correm juntas; a primeira tela só aparece quando as duas terminam.
  const destinoInicial = useRef<Etapa | null>(null);
  const introAcabou = useRef(false);
  const seguirDaIntro = useCallback(() => {
    if (introAcabou.current && destinoInicial.current) irPara(destinoInicial.current);
  }, [irPara]);
  const fimDaIntro = useCallback(() => {
    introAcabou.current = true;
    seguirDaIntro();
  }, [seguirDaIntro]);

  // Abertura: navegador embutido? já tem acesso?
  useEffect(() => {
    const embutido = navegadorEmbutidoQueBloqueia(navigator.userAgent);
    if (embutido) {
      router.replace(`/abrir-no-safari?app=${encodeURIComponent(embutido)}&volta=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    biometriaDisponivel().then(setTemBiometria);
    try {
      const salvo = sessionStorage.getItem(CHAVE_INICIO);
      if (salvo) setInicio(Number(salvo));
    } catch {
      /* ok */
    }
    fetch('/api/config')
      .then((r) => r.json())
      .then((c: { carenciaSegundos?: number }) => setCarenciaSegundos(c.carenciaSegundos ?? null))
      .catch(() => {});
    fetch('/api/sessao')
      .then((r) => r.json())
      .then((d: { usuario: unknown }) => {
        if (d.usuario) setVoltouAgora(true);
        destinoInicial.current = d.usuario ? 'valor' : 'abertura';
        seguirDaIntro();
      })
      .catch(() => {
        destinoInicial.current = 'abertura';
        seguirDaIntro();
      });
  }, [router, seguirDaIntro]);

  const comecarCronometro = useCallback(() => {
    const t = Date.now();
    setInicio(t);
    fimRef.current = null;
    try {
      sessionStorage.setItem(CHAVE_INICIO, String(t));
    } catch {
      /* ok */
    }
    return t;
  }, []);

  // ───────── ações ─────────

  async function experimentar(forcar = false) {
    comecarCronometro();
    setErro(null);
    // Sem leitor biométrico neste aparelho (ex.: computador sem Windows Hello): em vez de abrir
    // um diálogo do sistema que confunde, explicamos e oferecemos os dois caminhos.
    if (temBiometria === false && !forcar) {
      irPara('sem-biometria');
      return;
    }
    setEtapa('criando');
    try {
      await criarAcessoComBiometria();
      irPara('valor');
    } catch (e) {
      const nome = (e as Error)?.name ?? '';
      const msg = String((e as Error)?.message ?? '');
      if (nome === 'NotAllowedError' || /not allowed|cancel/i.test(msg)) {
        if (temBiometria === false) irPara('sem-biometria');
        else setEtapa('inicio');
        setErro('Você cancelou o Face ID. Sem problema: toque no botão de novo quando quiser.');
      } else {
        irPara('sem-biometria');
      }
    }
  }

  async function semBiometria() {
    setErro(null);
    setOcupado(true);
    try {
      if (!inicio) comecarCronometro();
      await criarAcessoSemBiometria();
      irPara('valor');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function entrarDeNovo() {
    setErro(null);
    setOcupado(true);
    try {
      await entrar();
      setVoltouAgora(true);
      irPara('valor');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não conseguimos confirmar seu acesso neste aparelho.');
    } finally {
      setOcupado(false);
    }
  }

  async function continuarComValor(novoInicio?: number) {
    setErro(null);
    setOcupado(true);
    const t = novoInicio ?? inicio ?? comecarCronometro();
    try {
      const p = await postar<PedidoCriado>('/api/pedidos', {
        valorCentavos: reaisParaCentavos(valorTexto),
        sessao,
        inicioJornada: new Date(t).toISOString(),
      });
      setPedido(p);
      irPara('confirmar');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'sem_sessao') irPara('inicio', 'tras');
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!pedido) return;
    setErro(null);
    setOcupado(true);
    try {
      const assinatura = await assinar(pedido.desafio.desafio);
      const v = await postar<VisaoPedido>(`/api/pedidos/${pedido.id}/consentimento`, { desafioId: pedido.desafio.id, assinatura });
      setVisao(v);
      irPara('pix');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'desafio_expirado') {
        await continuarComValor();
        return;
      }
      setErro(e instanceof ErroApi ? e.message : 'A confirmação foi cancelada. Toque de novo para confirmar.');
    } finally {
      setOcupado(false);
    }
  }

  async function pagarNoBanco() {
    const r = await postar<{ pago: boolean; mensagem: string }>('/api/banco/pagar', { txid: visao!.pix!.txid });
    if (r.pago) {
      // Atualiza o estado antes de trocar de tela (evita mostrar "ainda não recebemos").
      const atual = await fetch(`/api/pedidos/${visao!.id}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (atual) setVisao(atual as VisaoPedido);
      setBancoAberto(false);
      irPara('acompanhando');
    }
    return r;
  }

  // Acompanhamento: consulta o estado até ficar final.
  useEffect(() => {
    if (!visao || !['pix', 'acompanhando'].includes(etapa)) return;
    let vivo = true;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/pedidos/${visao.id}`, { cache: 'no-store' });
        if (!r.ok) return;
        const v = (await r.json()) as VisaoPedido;
        if (!vivo) return;
        setVisao(v);
        if (v.estado !== 'AGUARDANDO_PAGAMENTO' && etapa === 'pix') irPara('acompanhando');
        if (v.estado === 'CONCLUIDO') {
          fimRef.current = Date.now();
          irPara('recibo');
        } else if (v.final) irPara('falha');
      } catch {
        /* sem conexão: tenta no próximo ciclo */
      }
    }, 800);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [visao, etapa, irPara]);

  /** Pix vencido: gera outro pedido com o mesmo valor, já com o cronômetro zerado. */
  function gerarNovoPix() {
    const t = comecarCronometro();
    setCopiado(false);
    continuarComValor(t);
  }

  function recomecar() {
    comecarCronometro();
    setErro(null);
    // As limpezas acontecem dentro da transição, para a tela antiga não "piscar" vazia antes de sair.
    transicionar(() => {
      setCopiado(false);
      setPedido(null);
      setVisao(null);
      setEtapa('valor');
    }, 'tras');
  }

  const cronometro = ['criando', 'valor', 'confirmar', 'pix', 'acompanhando'].includes(etapa) ? inicio : null;

  // ───────── telas ─────────

  if (etapa === 'carregando') {
    return <IntroGlina aoTerminar={fimDaIntro} />;
  }

  // Abertura: marca da Glina e a abóbada de hachuras "escorrendo" do topo do bloco grafite.
  if (etapa === 'abertura') {
    const n = 48;
    const alturas = Array.from({ length: n }, (_, i) => Math.round(26 + 124 * (1 - Math.sin((Math.PI * i) / (n - 1)))));
    const cores = alturas.map((_, i) => (i % 6 === 0 ? '#C9A48A' : '#8A6E4C'));
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
        <div className="flex flex-1 flex-col px-[26px]" style={{ paddingTop: 'max(28px, env(safe-area-inset-top))' }}>
          <TresBarras />
          <div className="min-h-10 flex-1" />
          <span className="l-editorial">Do Pix à cota em 60 segundos</span>
          <h1 className="mt-4">
            <LogoGlina altura={112} />
            <span className="sr-only">Glina</span>
          </h1>
          <span className="mb-8 mt-1 font-marca text-[42px] font-normal leading-[1.05] tracking-[-0.04em] text-[#6C6A66]">fundo global</span>
        </div>
        <div className="l-escuro flex flex-col gap-4 px-[26px]" style={{ paddingBottom: 'max(26px, env(safe-area-inset-bottom))' }}>
          <HachurasDePontos alturas={alturas} cores={cores} alinhar="start" altura={150} />
          <p className="text-[18px] leading-[1.45] text-creme-200">Seu investimento no exterior, do Pix ao recibo.</p>
          <button
            className="botao-principal claro"
            onClick={() => {
              setSlide(0);
              irPara('slides');
            }}
            data-testid="abertura"
          >
            Experimentar agora
          </button>
          <button className="py-1 text-center text-[16px] text-creme-200 underline underline-offset-4" onClick={entrarDeNovo} disabled={ocupado}>
            {ocupado ? 'Entrando…' : 'Já tenho acesso · Entrar'}
          </button>
          {erro && <p className="text-center text-[15px] text-pessego-300">{erro}</p>}
          <span className="text-center text-[14px] text-[#ABA59A]">Simulação com dados fictícios</span>
        </div>
      </div>
    );
  }

  // Três slides de boas-vindas. O cronômetro só começa depois, em "Criar meu acesso".
  if (etapa === 'slides') {
    const slides = [
      {
        titulo: 'Seu dinheiro',
        tom: 'lá fora, fácil.',
        texto: 'Invista num fundo no exterior pagando com Pix, em menos de 1 minuto.',
      },
      {
        titulo: 'Você entra',
        tom: 'com o seu rosto.',
        texto: 'Sem senha para decorar. O seu celular é a chave.',
      },
      {
        titulo: 'Só você move',
        tom: 'suas cotas.',
        texto: 'Nenhum resgate acontece sem você confirmar com o seu rosto.',
      },
    ];
    const s = slides[slide];
    const ultimo = slide === ULTIMO_SLIDE;
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col" key={slide}>
        <div className="flex flex-col px-6" style={{ paddingTop: 'max(24px, env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-3.5">
            <button
              className="-ml-2 px-2 py-2.5 font-display text-[18px] leading-none"
              onClick={() => (slide === 0 ? irPara('abertura', 'tras') : transicionar(() => setSlide(slide - 1), 'tras'))}
              aria-label={slide === 0 ? 'Voltar para a abertura' : 'Voltar ao slide anterior'}
              data-testid="voltar-slide"
            >
              ←
            </button>
            <span className="font-numero text-[14px] font-semibold tracking-[0.06em]">0{slide + 1} / 03</span>
            <div className="grid flex-1 grid-cols-3 gap-1.5" aria-hidden>
              {slides.map((_, i) => (
                <div key={i} className={`h-[3px] ${i <= slide ? 'bg-tinta' : 'bg-cacau-300'}`} />
              ))}
            </div>
            {ultimo ? (
              <span className="w-11" />
            ) : (
              <button className="py-2.5 font-display text-[16px] font-medium" onClick={() => irPara('inicio')} data-testid="pular">
                Pular
              </button>
            )}
          </div>
          <h1 className="l-titulo surgir mt-10 text-[38px]">
            {s.titulo}
            <br />
            <span className="tom">{s.tom}</span>
          </h1>
          <p className="l-texto surgir mt-4">{s.texto}</p>
        </div>
        <div className="min-h-6 flex-1" />
        <div className="l-escuro flex min-h-[420px] flex-col px-6 pt-6" style={{ paddingBottom: 'max(26px, env(safe-area-inset-bottom))' }}>
          <div className="flex flex-1 flex-col items-center justify-end">
            {slide === 0 && <SlideLina />}
            {slide === 1 && <SlideRosto />}
            {slide === 2 && <SlideCotas />}
          </div>
          <button
            className="botao-principal claro mt-6"
            onClick={() => (ultimo ? irPara('inicio') : transicionar(() => setSlide(slide + 1)))}
            data-testid="proximo"
          >
            {ultimo ? 'Vamos começar' : 'Próximo'}
          </button>
        </div>
      </div>
    );
  }

  if (etapa === 'inicio' || etapa === 'criando') {
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={1} />
          <Titulo sub="O Face ID cria uma chave que fica só no seu celular. Sem senha para criar nem decorar.">
            Primeiro, seu acesso.
            <br />
            <span className="tom">Leva 5 segundos.</span>
          </Titulo>
          {/* Se algo der errado aqui (ex.: a pessoa cancelou o Face ID), quem avisa é a própria Lina. */}
          {erro ? (
            <FalaDaLina pose="pensando">{erro}</FalaDaLina>
          ) : (
            <FalaDaLina pose="ola">
              O iPhone vai perguntar se pode salvar uma <b>chave-senha</b>. É só tocar em <b>Continuar</b>.
            </FalaDaLina>
          )}
          <div className="mt-auto space-y-3 pt-8">
            <button className="botao-principal" onClick={() => experimentar()} disabled={etapa === 'criando'} data-testid="experimentar">
              {etapa === 'criando' ? <Carregando texto="Confirme com seu rosto…" /> : 'Criar meu acesso com Face ID'}
            </button>
            <button className="botao-secundario" onClick={entrarDeNovo} disabled={ocupado}>
              {ocupado ? 'Entrando…' : 'Já tenho acesso · Entrar'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'sem-biometria') {
    return (
      <Moldura voltar={() => irPara('inicio', 'tras')} cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo>
            Este aparelho
            <br />
            <span className="tom">não liberou o rosto agora.</span>
          </Titulo>
          <FalaDaLina pose="pensando">Tudo bem! Dá para continuar de outro jeito.</FalaDaLina>
          <div className="l-texto mt-6 space-y-4 text-[17px]">
            <p>Você pode seguir com um acesso guardado só neste navegador. Ele serve para conhecer a demonstração.</p>
            <p>No celular, com Face ID, a experiência é a completa: abra este endereço no Safari ou no Chrome.</p>
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={semBiometria} disabled={ocupado} data-testid="sem-biometria">
              {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar sem biometria (demonstração)'}
            </button>
            <button className="botao-secundario" onClick={() => experimentar(true)}>
              Tentar com rosto ou digital
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'valor') {
    const centavos = reaisParaCentavos(valorTexto);
    const previa = previaLocal(centavos);
    return (
      <Moldura
        cronometro={cronometro}
        base={
          <BaseEscura>
            <span className="l-rotulo">Você recebe</span>
            <div className="flex items-baseline">
              <Numero texto={previa ? formatarCotas(previa.cotasMicro) : '—'} tamanho={68} />
              <span className="ml-2 font-display text-[22px]">cotas</span>
            </div>
            <button
              className="botao-principal claro mt-1"
              onClick={() => continuarComValor()}
              disabled={ocupado || !previa}
              data-testid="continuar-valor"
            >
              {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar'}
            </button>
            <span className="text-[14px] text-[#ABA59A]">Fundo Global Glina · simulação com dados fictícios</span>
          </BaseEscura>
        }
      >
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={2} />
          {voltouAgora && <p className="mb-3 text-[16px] text-sucesso">Que bom te ver de novo.</p>}
          <label className="block">
            <span className="l-rotulo">Quanto você investe</span>
            <div className="mt-1 flex items-baseline gap-1 border-b-[1.5px] border-tinta pb-1 focus-within:border-pessego-500">
              <span className="l-numero text-[34px] text-tinta-suave">R$</span>
              <input
                inputMode="decimal"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))}
                className="l-numero w-full min-w-0 bg-transparent text-[60px] text-tinta outline-none"
                data-testid="valor"
                aria-label="Valor em reais"
              />
            </div>
          </label>
          <span className="mt-2 text-[16px] text-tinta-suave">
            Toque no valor para mudar. Mínimo {formatarReais(VALOR_MINIMO_CENTAVOS).replace(',00', '')}.
          </span>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {VALORES_RAPIDOS.map((v) => (
              <button
                key={v}
                onClick={() => setValorTexto((v / 100).toLocaleString('pt-BR'))}
                className={`border-[1.5px] py-2.5 font-display text-[16px] font-medium ${
                  centavos === v ? 'border-tinta bg-tinta text-creme-100' : 'border-cacau-300 text-tinta'
                }`}
              >
                {formatarReais(v).replace(',00', '')}
              </button>
            ))}
          </div>
          {previa ? (
            <>
              <CaminhoDoDinheiro previa={previa} />
              <div className="mt-5">
                <FalaDaLina pose="rosto">Tudo o que sai do seu dinheiro está aqui. Sem cobrança escondida.</FalaDaLina>
              </div>
            </>
          ) : (
            <div className="mt-6">
              <Aviso>
                {centavos > VALOR_MAXIMO_CENTAVOS
                  ? `O máximo por pessoa nesta demonstração é ${formatarReais(VALOR_MAXIMO_CENTAVOS).replace(',00', '')}. Escolha um valor menor.`
                  : `Escolha um valor a partir de ${formatarReais(VALOR_MINIMO_CENTAVOS).replace(',00', '')} para ver quanto você recebe.`}
              </Aviso>
            </div>
          )}
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
        </div>
      </Moldura>
    );
  }

  if (etapa === 'confirmar' && pedido) {
    const valorPago = pedido.previa.linhas.find((l) => l.rotulo === 'Você paga')?.valor ?? formatarReais(reaisParaCentavos(valorTexto));
    const itens = [
      <>
        Comprar <b>{pedido.previa.cotas} cotas</b> do Fundo Global Glina por <b>{valorPago}</b>.
      </>,
      <>As cotas ficam na sua conta. Só você pode movê-las.</>,
      <>Resgate liberado após 30 dias{carenciaSegundos != null ? ` (nesta demonstração, ${textoDuracao(carenciaSegundos)})` : ''}.</>,
    ];
    return (
      <Moldura cronometro={cronometro} voltar={() => irPara('valor', 'tras')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo rotulo="Antes de pagar">
            Confira o que você
            <br />
            <span className="tom">está autorizando.</span>
          </Titulo>
          <ol className="border-t-[1.5px] border-tinta">
            {itens.map((t, i) => (
              <li key={i} className="flex gap-3 border-b border-cacau-300 py-3 text-[17px] leading-snug">
                <span className="w-4 shrink-0 font-display font-semibold">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <details className="group border-b border-cacau-300 py-3">
            <summary className="cursor-pointer select-none text-[16px] font-bold">Ver todos os custos</summary>
            <div className="mt-1">
              {pedido.previa.linhas.map((l) => (
                <Linha key={l.rotulo} rotulo={l.rotulo} valor={l.valor} />
              ))}
              <Linha forte rotulo={`Cotas (${pedido.previa.valorCota} cada)`} valor={pedido.previa.cotas} />
            </div>
          </details>
          <section className="mt-5 border-[1.5px] border-tinta p-4" aria-labelledby="autorizacao">
            <h2 id="autorizacao" className="l-rotulo mb-2 text-pessego-700">
              O texto que você assina
            </h2>
            <p className="text-[17px] leading-snug text-tinta" data-testid="texto-consentimento">
              {pedido.texto}
            </p>
          </section>
          <div className="mt-5">
            <FalaDaLina pose="explicando">Essa confirmação fica guardada como prova de que foi você quem pediu.</FalaDaLina>
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={confirmar} disabled={ocupado} data-testid="confirmar">
              {ocupado ? <Carregando texto="Confirmando…" /> : 'Confirmar com Face ID'}
            </button>
            <p className="mt-2 text-center text-[14px] text-tinta-suave">Você só paga no próximo passo.</p>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'pix' && visao?.pix) {
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={3} />
          <Titulo sub="Abra o app do seu banco, escolha Pix e cole o código.">
            Pague com Pix
            <br />
            <span className="tom">{formatarReais(visao.valorCentavos)}</span>
          </Titulo>
          <div className="flex flex-col items-center border-[1.5px] border-tinta p-5">
            <Qr texto={visao.pix.copiaECola ?? ''} tamanho={176} rotulo="QR Code de demonstração" />
            <ValidadeCobranca expiraEm={visao.pix.expiraEm} />
            <p className="mt-1 text-center text-[12.5px] text-tinta-suave">QR de demonstração: nenhum banco real consegue pagá-lo.</p>
          </div>
          <div className="mt-5">
            <FalaDaLina pose="pensando">Assim que o banco avisar, eu sigo sozinha.</FalaDaLina>
          </div>
          <div className="mt-auto space-y-3 pt-6">
            <span className="l-rotulo block text-center text-[11.5px] text-pessego-700">Simulação</span>
            <button className="botao-principal" onClick={() => setBancoAberto(true)} data-testid="abrir-banco">
              Pagar com o banco de teste
            </button>
            <button
              className="botao-secundario"
              onClick={() =>
                navigator.clipboard
                  ?.writeText(visao.pix?.copiaECola ?? '')
                  .then(() => setCopiado(true))
                  .catch(() => {})
              }
            >
              {copiado ? 'Código copiado ✓' : 'Copiar código Pix'}
            </button>
            <button className="block w-full py-1 text-center text-[15px] text-tinta-suave underline underline-offset-4" onClick={recomecar}>
              Desistir (nada foi cobrado)
            </button>
          </div>
        </div>
        {bancoAberto && (
          <BancoFicticio txid={visao.pix.txid} valorCentavos={visao.valorCentavos} aoFechar={() => setBancoAberto(false)} aoPagar={pagarNoBanco} />
        )}
      </Moldura>
    );
  }

  if (etapa === 'acompanhando' && visao) {
    const e = visao.estado;
    const pago = ['PAGO', 'EMITINDO', 'EMISSAO_PENDENTE', 'CONCLUIDO'].includes(e);
    const cotas = visao.cotasMicro / MICRO;
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub={pago ? 'Agora estamos registrando suas cotas. Leva alguns segundos.' : 'Você pode deixar esta tela aberta.'}>
            {pago ? 'Recebemos' : 'Quase'}
            <br />
            <span className="tom">{pago ? 'seu Pix.' : 'lá…'}</span>
          </Titulo>
          <div className="l-escuro -mx-[22px] px-[22px] py-5">
            <div className="h-[120px]">{pago && <HachurasDePontos alturas={linhasDasCotas(cotas, 120)} cor="#F4F2ED" espessura={3} altura={120} duracaoMs={1500} />}</div>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-t-[1.5px] border-[#8A6E4C] pt-2.5">
              <span className="l-rotulo text-[#ABA59A]">Cada linha que aparece é uma cota chegando</span>
              {escalaCotas(cotas).porLinha > 1 && <span className="shrink-0 text-[13px] text-[#ABA59A]">1 linha = {escalaCotas(cotas).porLinha} cotas</span>}
            </div>
          </div>
          <ol className="mt-5" data-testid="progresso">
            <Passo estado={pago ? 'feito' : 'agora'}>Pagamento recebido</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : pago ? 'agora' : 'depois'}>Registrando as cotas no seu nome</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : 'depois'}>Recibo pronto</Passo>
          </ol>
          {e === 'EMISSAO_PENDENTE' && (
            <div className="mt-5">
              <FalaDaLina pose="pensando">
                <b>Seu dinheiro está protegido.</b> Recebemos o Pix, mas o registro está demorando. Seguimos tentando sozinhos — você não
                precisa pagar de novo.
              </FalaDaLina>
            </div>
          )}
          {e === 'AGUARDANDO_PAGAMENTO' && (
            <div className="mt-5">
              <Aviso>Ainda não recebemos a confirmação do Pix.</Aviso>
              <button className="botao-secundario mt-3" onClick={() => irPara('pix', 'tras')}>
                Voltar para o Pix
              </button>
            </div>
          )}
        </div>
      </Moldura>
    );
  }

  if (etapa === 'recibo' && visao) {
    const duracao = visao.duracaoJornadaMs ?? (inicio && fimRef.current ? fimRef.current - inicio : null);
    const segundos = duracao != null ? duracao / 1000 : null;
    const quando = visao.concluidoEm ? new Date(visao.concluidoEm) : null;
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col bg-creme-200" data-testid="recibo">
        <div className="l-escuro flex items-center justify-between px-[22px] pb-4" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
          <AvatarLina pose="comemorando" />
          <span className="l-rotulo text-[14px]">Comprovante</span>
          <SimboloGlina altura={30} cor="#C9A48A" />
        </div>
        <div className="surgir flex flex-col items-center gap-3 px-[22px] pb-6 pt-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center bg-cacau-900" aria-hidden>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#F4F2ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l4 4 10-10" />
            </svg>
          </div>
          <h1 className="sr-only">Pronto! As cotas são suas.</h1>
          <Numero texto={`+${formatarCotas(visao.cotasMicro)}`} tamanho={68} />
          <p className="text-[18px]">
            cotas na sua conta
            {segundos != null && (
              <>
                {' '}
                · pronto em{' '}
                <b data-testid="duracao" className="tabular-nums">
                  {segundos.toFixed(1).replace('.', ',')} s
                </b>
              </>
            )}
          </p>
        </div>
        <div className="grid grid-cols-[112px_1fr] border-y-[1.5px] border-tinta">
          <div className="flex flex-col items-center justify-center gap-2 border-r-[1.5px] border-tinta px-2 py-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#241F1B" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
              <path d="M12 3l9 9-9 9-9-9z" />
              <path d="M12 8l4 4-4 4-4-4z" />
            </svg>
            <span className="l-rotulo">Pix</span>
            <Numero texto={formatarReais(visao.valorCentavos)} tamanho={19} />
          </div>
          <div className="flex flex-col">
            <LinhaRecibo rotulo="Pedido" valor={visao.codigo} />
            <LinhaRecibo rotulo="Data" valor={quando ? quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'} />
            <LinhaRecibo rotulo="Hora" valor={quando ? quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'} />
            <LinhaRecibo rotulo="Situação" valor={<span className="font-bold text-sucesso">Registradas em seu nome</span>} />
            <LinhaRecibo
              rotulo="Onde conferir"
              valor={
                <Link className="l-link" href={`/recibo/${visao.id}#registro`}>
                  Registro público ›
                </Link>
              }
              ultima
            />
          </div>
        </div>
        {segundos != null && (
          <div className="px-[22px] pt-4">
            <ReguaSegundos segundos={segundos} />
            <p className="mt-1.5 text-[14px] text-tinta-suave">
              Cada traço é um segundo. Meta: 60. Esta compra levou {segundos.toFixed(1).replace('.', ',')} s.
            </p>
          </div>
        )}
        <div className="px-[22px] pt-4">
          <CamadaTecnica>
            <LinhaTecnica rotulo="Rede">{visao.detalhes.rede}</LinhaTecnica>
            <LinhaTecnica rotulo="Transação de emissão">{visao.detalhes.transacao}</LinhaTecnica>
            <LinhaTecnica rotulo="Identificador do pagamento (bytes32)">{visao.detalhes.pagamentoId}</LinhaTecnica>
            <LinhaTecnica rotulo="Identificador do Pix">{visao.detalhes.endToEndId}</LinhaTecnica>
            <LinhaTecnica rotulo="Tentativas de emissão">{visao.detalhes.tentativas}</LinhaTecnica>
          </CamadaTecnica>
        </div>
        <div className="flex-1" />
        <div className="space-y-3 px-[22px] pt-6" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
          <p className="text-center text-[15px]">Só você move estas cotas.</p>
          <Link className="botao-principal" href={`/app/cotas${sessao ? `?s=${sessao}` : ''}`}>
            Ver minhas cotas
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <Link className="botao-secundario text-[15px]" href={`/recibo/${visao.id}`}>
              Guardar recibo
            </Link>
            <button className="botao-secundario text-[15px]" onClick={recomecar}>
              Investir de novo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (etapa === 'falha' && visao) {
    const caso = FALHAS[visao.estado] ?? FALHA_GENERICA;
    const acao =
      caso.acao === 'novo-pix'
        ? { texto: 'Gerar novo Pix', onClick: gerarNovoPix }
        : caso.acao === 'inicio'
          ? { texto: 'Voltar ao início', onClick: () => irPara('abertura', 'tras') }
          : { texto: 'Tentar de novo', onClick: recomecar };
    return (
      <Moldura avatar="pensando">
        <div className="surgir flex flex-1 flex-col" data-testid="falha">
          <Titulo>
            {caso.titulo}
            <br />
            <span className="tom">{caso.tom}</span>
          </Titulo>
          <FalaDaLina pose="pensando">
            {visao.mensagem}
            {caso.explicacao && <span className="mt-1 block text-tinta-suave">{caso.explicacao}</span>}
          </FalaDaLina>
          <div className="mt-5 border-t-[1.5px] border-tinta">
            <Linha rotulo="Pedido" valor={visao.codigo} />
            <Linha rotulo="Valor" valor={formatarReais(visao.valorCentavos)} />
            <Linha rotulo="Cotas registradas" valor="nenhuma" />
            {visao.devolucao && <Linha rotulo="Devolução do Pix" valor={<span className="font-mono text-[12px]">{visao.devolucao}</span>} />}
          </div>
          <div className="mt-4">
            <CamadaTecnica>
              <LinhaTecnica rotulo="Estado">{visao.estado}</LinhaTecnica>
              <LinhaTecnica rotulo="Motivo">{visao.detalhes.erro ?? '—'}</LinhaTecnica>
            </CamadaTecnica>
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={acao.onClick} disabled={ocupado}>
              {ocupado ? <Carregando texto="Preparando…" /> : acao.texto}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  return (
    <Moldura>
      <button className="botao-principal" onClick={() => irPara('abertura')}>
        Recomeçar
      </button>
    </Moldura>
  );
}

type CasoDeFalha = { titulo: string; tom: string; explicacao?: string; acao: 'novo-pix' | 'tentar' | 'inicio' };

// Um texto para cada falha (roteiro de textos). A mensagem principal vem do servidor; aqui ficam
// o título, o que a pessoa pode fazer e a explicação curta da Lina.
const FALHAS: Record<string, CasoDeFalha> = {
  EXPIRADO: {
    titulo: 'O Pix expirou.',
    tom: 'Nada foi cobrado.',
    explicacao: 'O código vale por alguns minutos. Gere outro quando quiser: o valor continua o mesmo.',
    acao: 'novo-pix',
  },
  VALOR_DIVERGENTE: {
    titulo: 'O valor pago foi diferente.',
    tom: 'Devolvemos o Pix.',
    explicacao: 'Para sua segurança, só registramos cotas quando o valor é exatamente o combinado.',
    acao: 'tentar',
  },
  FALHA_EMISSAO: {
    titulo: 'Não conseguimos registrar.',
    tom: 'Devolvemos o Pix.',
    explicacao: 'Seu dinheiro voltou para a sua conta e nenhuma cota ficou pela metade.',
    acao: 'tentar',
  },
  RECUSADO: {
    titulo: 'Não foi possível concluir.',
    tom: 'Nada foi cobrado.',
    explicacao: 'Isso acontece quando o cadastro não passa na verificação. Nenhum valor saiu da sua conta.',
    acao: 'inicio',
  },
};
const FALHA_GENERICA: CasoDeFalha = { titulo: 'Não deu certo', tom: 'desta vez.', acao: 'tentar' };

/** Prévia calculada no próprio celular, com os mesmos parâmetros do servidor. Fora dos limites, null. */
function previaLocal(centavos: number): Previa | null {
  try {
    return calcularPrevia(centavos);
  } catch {
    return null;
  }
}

function textoDuracao(segundos: number) {
  if (segundos <= 0) return 'imediato';
  if (segundos < 120) return `${segundos} segundos`;
  if (segundos < 7200) return `${Math.round(segundos / 60)} minutos`;
  return `${Math.round(segundos / 3600)} horas`;
}

/**
 * O caminho do dinheiro: quanto sai em cada desconto e quanto vai para o fundo.
 * Embaixo, uma régua de 100 linhas (cada linha, 1% do que a pessoa paga) com os custos coloridos:
 * com valores pequenos a taxa fixa ocupa várias linhas; com valores grandes, quase nenhuma.
 */
function CaminhoDoDinheiro({ previa }: { previa: Previa }) {
  const p = previa.parametros;
  const paraReais = (centavosUsd: number) => Math.round((centavosUsd * p.cambioMilesimos) / 1000);
  const taxaEmReais = paraReais(previa.taxaCentavosUsd);
  const fundoEmReais = paraReais(previa.investidoCentavosUsd);
  const pct = (centavos: number) => (100 * centavos) / previa.valorCentavos;
  const pctIof = pct(previa.iofCentavos);
  const pctTaxa = pct(taxaEmReais);
  const linhasIof = previa.iofCentavos > 0 ? Math.max(1, Math.round(pctIof)) : 0;
  const linhasTaxa = taxaEmReais > 0 ? Math.max(1, Math.round(pctTaxa)) : 0;
  const linhasFundo = Math.max(0, 100 - linhasIof - linhasTaxa);
  const COR = { fundo: '#241F1B', iof: '#A0805A', taxa: '#CFB79E' };
  const cores = [
    ...Array.from({ length: linhasFundo }, () => COR.fundo),
    ...Array.from({ length: linhasIof }, () => COR.iof),
    ...Array.from({ length: linhasTaxa }, () => COR.taxa),
  ];
  const porcento = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const linhas: { rotulo: string; valor: string; nota?: string; desconto?: boolean; forte?: boolean }[] = [
    { rotulo: 'Você paga', valor: formatarReais(previa.valorCentavos), nota: 'Pelo Pix, de uma vez.' },
    {
      rotulo: `IOF (${(p.iofBps / 100).toLocaleString('pt-BR')}%)`,
      valor: `− ${formatarReais(previa.iofCentavos)}`,
      nota: 'Imposto federal sobre o câmbio.',
      desconto: true,
    },
    {
      rotulo: 'Taxa fixa',
      valor: `− ${formatarDolares(previa.taxaCentavosUsd)}`,
      nota: `Cerca de ${formatarReais(taxaEmReais)}. É a mesma em qualquer valor.`,
      desconto: true,
    },
    {
      rotulo: 'Vai para o fundo',
      valor: formatarDolares(previa.investidoCentavosUsd),
      nota: `Cerca de ${formatarReais(fundoEmReais)}, no câmbio de R$ ${formatarCambio(p.cambioMilesimos)} por dólar.`,
      forte: true,
    },
  ];
  return (
    <div className="mt-6">
      <div className="border-t-[1.5px] border-tinta">
        {linhas.map((l) => (
          <div key={l.rotulo} className={`py-2.5 ${l.forte ? '' : 'border-b border-cacau-300'}`}>
            <div className="flex items-baseline justify-between gap-4">
              <span className={`l-rotulo ${l.desconto ? 'text-pessego-700' : ''}`}>{l.rotulo}</span>
              <Numero texto={l.valor} tamanho={l.forte ? 28 : 22} className={l.desconto ? 'text-pessego-700' : ''} />
            </div>
            {l.nota && <div className="mt-0.5 text-[14.5px] text-tinta-suave">{l.nota}</div>}
          </div>
        ))}
      </div>
      <div className="mt-4">
        <Hachuras alturas={cores.map(() => 30)} cores={cores} altura={30} />
        <p className="mt-2 text-[14.5px] text-tinta-suave">Cada linha, 1% do que você paga.</p>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[14.5px]">
          <Legenda cor={COR.fundo} texto={`Fundo ${porcento(100 - pctIof - pctTaxa)}`} />
          <Legenda cor={COR.iof} texto={`IOF ${porcento(pctIof)}`} />
          <Legenda cor={COR.taxa} texto={`Taxa ${porcento(pctTaxa)}`} />
        </div>
      </div>
    </div>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-3" style={{ background: cor }} aria-hidden />
      <span className="font-numero">{texto}</span>
    </span>
  );
}

function LinhaRecibo({ rotulo, valor, ultima }: { rotulo: string; valor: React.ReactNode; ultima?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 px-3.5 py-3 ${ultima ? '' : 'border-b border-cacau-300'}`}>
      <span className="l-rotulo text-[12px]">{rotulo}</span>
      <span className="text-right font-numero text-[15.5px]">{valor}</span>
    </div>
  );
}

function SlideLina() {
  const base = Array.from({ length: 44 }, (_, i) => {
    const d = Math.abs(i - 21.5) / 21.5;
    return Math.round(54 - 40 * d * d);
  });
  return (
    <>
      <Lina pose="ola" tamanho={226} />
      <Hachuras alturas={base} alinhar="start" altura={54} className="mt-2.5 w-full" animar origem="top" intervaloMs={12} />
    </>
  );
}

function SlideRosto() {
  const scan = Array.from({ length: 24 }, (_, i) => Math.round(30 + 110 * Math.sin((Math.PI * (i + 0.5)) / 24)));
  const canto = 'absolute h-[34px] w-[34px] border-creme-100';
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-[190px] w-[190px]">
        <div className="absolute inset-[22px]">
          <Hachuras alturas={scan} alinhar="center" altura={146} animar intervaloMs={30} />
        </div>
        <div className={`${canto} left-0 top-0 border-l-2 border-t-2`} />
        <div className={`${canto} right-0 top-0 border-r-2 border-t-2`} />
        <div className={`${canto} bottom-0 left-0 border-b-2 border-l-2`} />
        <div className={`${canto} bottom-0 right-0 border-b-2 border-r-2`} />
        <svg className="absolute left-[55px] top-[55px]" width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#F4F2ED" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
        </svg>
      </div>
      <span className="l-rotulo text-[#ABA59A]">Face ID · biometria do seu celular</span>
    </div>
  );
}

function SlideCotas() {
  const alturas = Array.from({ length: 19 }, (_, i) => (i < 18 ? 150 : 62));
  return (
    <div className="flex w-full flex-col gap-3.5">
      <Hachuras alturas={alturas} cor="#F4F2ED" espessura={3} altura={150} animar intervaloMs={60} />
      <div className="flex items-baseline justify-between border-t-[1.5px] border-[#8A6E4C] pt-2.5">
        <span className="l-rotulo text-[#ABA59A]">Cada linha, uma cota</span>
        <Numero texto="18,41" tamanho={26} />
      </div>
      <span className="text-[17px] leading-snug">A engrenagem é nossa. O volante é seu.</span>
    </div>
  );
}

function ValidadeCobranca({ expiraEm }: { expiraEm: string | Date | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!expiraEm) return null;
  const s = Math.max(0, Math.round((new Date(expiraEm).getTime() - agora) / 1000));
  const m = Math.floor(s / 60);
  return (
    <div className={`mt-3 font-numero text-[15px] font-medium tabular-nums ${s < 30 ? 'text-alerta' : 'text-tinta'}`}>
      {s === 0 ? 'Este Pix venceu' : `Aguardando pagamento · vale por ${m > 0 ? `${m} min ` : ''}${String(s % 60).padStart(2, '0')} s`}
    </div>
  );
}

export { Cronometro };
