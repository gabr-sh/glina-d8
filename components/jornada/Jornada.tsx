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
import { MapaDePontos } from '@/components/auditoria/MapaDePontos';
import { IntroGlina } from '@/components/IntroGlina';
import { GlosaAssinada } from '@/components/GlosaAssinada';
import { SeletorIdiomaAvulso } from '@/components/SeletorIdioma';
import { Moldura, BaseEscura, Etapas, Titulo, Aviso, Linha, Carregando, Passo, Cronometro } from './pecas';
import { BancoFicticio } from './BancoFicticio';
import { avisarPalco } from '@/lib/avisarPalco';
import { transicionar, type Direcao } from './transicao';
import {
  assinar,
  biometriaDisponivel,
  criarAcessoComBiometria,
  criarAcessoSemBiometria,
  criarAcessoPorEmail,
  EMAIL_DE_TESTE,
  esquecerAcesso,
  entrar,
  lerAcesso,
  postar,
  ErroApi,
} from '@/lib/cliente/acesso';
import { navegadorEmbutidoQueBloqueia, sistemaDoAparelho, type Sistema } from '@/lib/cliente/navegador';
import {
  calcularPrevia,
  formatarCambio,
  formatarCotas,
  formatarDolares,
  formatarReais,
  minimoDe,
  reaisParaCentavos,
  MICRO,
  PARAMETROS_CATALOGO,
  VALOR_MAXIMO_CENTAVOS,
  type Parametros,
  type Previa,
} from '@/lib/dinheiro';
import type { VisaoPedido } from '@/lib/servicos/pedidos';

type Etapa = 'carregando' | 'abertura' | 'slides' | 'entrar' | 'inicio' | 'criando' | 'sem-biometria' | 'email' | 'valor' | 'confirmar' | 'pix' | 'acompanhando' | 'recibo' | 'falha';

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
/** Telas que ganham uma entrada no histórico: o "voltar" do celular volta uma etapa, em vez de sair do app. */
const ETAPAS_COM_HISTORICO: Etapa[] = ['slides', 'inicio', 'sem-biometria', 'email', 'valor', 'confirmar', 'pix'];

/** Código do pedido sem quebra de linha no hífen ("GL-3R5KC" não vira "GL-" + "3R5KC"). */
const semQuebra = (texto: string) => texto.replace(/\b(GL|RS)-/g, '$1\u2011');

export function Jornada() {
  const router = useRouter();
  const params = useSearchParams();
  const sessao = params.get('s');
  /** Veio do botão "Investir" da tela Início: compra nova, já com acesso confirmado. */
  const veioDoInicio = params.get('investir') === '1';
  /** Veio do Início para continuar um Pix que ficou aberto. */
  const pedidoAberto = params.get('pedido');
  const linkInicio = `/app/cotas${sessao ? `?s=${sessao}` : ''}`;

  const [etapa, setEtapa] = useState<Etapa>('carregando');
  // Dentro do celular emulado da página de auditoria, conta à página em que tela está.
  useEffect(() => avisarPalco('compra', etapa), [etapa]);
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
  const [parametros, setParametros] = useState<Parametros>(PARAMETROS_CATALOGO);
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [bancoConectado, setBancoConectado] = useState(false);
  const [acessoLocal, setAcessoLocal] = useState(false);
  /** E-mail do acesso de teste (só quando a pessoa entrou por e-mail). */
  const [emailDoAcesso, setEmailDoAcesso] = useState<string | null>(null);
  const [emailTexto, setEmailTexto] = useState('');
  /**
   * Piloto automático, comandado pelo palco (seção Por dentro). Só existe quando o app roda dentro
   * do celular emulado: fora de um iframe, o app nem escuta. `pagar: false` deixa o Pix vencer.
   */
  const [piloto, setPiloto] = useState<{ pagar: boolean; email?: string; adulterar?: boolean } | null>(null);
  const [sistema, setSistema] = useState<Sistema>('outro');
  const fimRef = useRef<number | null>(null);

  // Histórico do navegador: cada etapa principal vira uma entrada, e o "voltar" do celular
  // (gesto do iPhone, botão do Android) volta uma etapa. `pilha` espelha as entradas que criamos.
  const pilha = useRef<Etapa[]>([]);
  const etapaRef = useRef<Etapa>('carregando');

  /**
   * Troca de tela com transição. Toda troca limpa o aviso da tela anterior.
   * Avançar cria uma entrada no histórico; voltar para a etapa anterior usa o próprio histórico,
   * para o botão da tela e o "voltar" do celular andarem juntos.
   */
  const irPara = useCallback((nova: Etapa, direcao: Direcao = 'frente', comHistorico = true) => {
    const p = pilha.current;
    if (comHistorico && direcao === 'tras') {
      const anterior = p.length >= 2 ? p[p.length - 2] : p.length === 1 ? destinoInicial.current : null;
      if (anterior === nova) {
        try {
          window.history.back(); // o tratamento de "popstate" abaixo faz a troca de tela
          return;
        } catch {
          /* segue sem histórico */
        }
      }
    }
    setErro(null);
    transicionar(() => setEtapa(nova), direcao);
    if (!comHistorico) return;
    try {
      if (direcao === 'frente' && ETAPAS_COM_HISTORICO.includes(nova) && p[p.length - 1] !== nova) {
        window.history.pushState({ glinaEtapa: nova }, '');
        p.push(nova);
      } else if (direcao === 'tras' && p.length) {
        // Voltou para uma tela que não é a anterior: a entrada atual passa a representá-la.
        window.history.replaceState({ ...(window.history.state ?? {}), glinaEtapa: nova }, '');
        p[p.length - 1] = nova;
      }
    } catch {
      /* sem histórico: a jornada funciona igual, só sem o voltar do sistema */
    }
  }, []);

  // A intro e a consulta da sessão correm juntas; a primeira tela só aparece quando as duas terminam.
  const destinoInicial = useRef<Etapa | null>(null);
  const introAcabou = useRef(false);
  const seguirDaIntro = useCallback(() => {
    // A primeira tela ocupa a entrada de histórico da própria página (não cria outra).
    if (introAcabou.current && destinoInicial.current) irPara(destinoInicial.current, 'frente', false);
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
      sessionStorage.setItem('glina-no-app', '1'); // permite que "← Voltar" das páginas avulsas volte para cá
    } catch {
      /* ok */
    }
    // O início salvo só serve para não perder a contagem se a página recarregar no meio da compra.
    // Nunca reaproveita uma jornada antiga (mais de 10 min) nem a de quem está começando uma compra nova.
    try {
      const salvo = Number(sessionStorage.getItem(CHAVE_INICIO));
      if (salvo && !veioDoInicio && Date.now() - salvo < 10 * 60_000) setInicio(salvo);
      else sessionStorage.removeItem(CHAVE_INICIO);
    } catch {
      /* ok */
    }
    fetch('/api/sessao')
      .then((r) => r.json())
      .then(async (d: { usuario: { bancoConectado?: boolean } | null }) => {
        setBancoConectado(!!d.usuario?.bancoConectado);
        setSistema(sistemaDoAparelho(navigator.userAgent));
        const guardado = lerAcesso();
        setAcessoLocal(guardado?.tipo === 'local');
        setEmailDoAcesso(guardado?.tipo === 'local' ? (guardado.email ?? null) : null);
        if (d.usuario && pedidoAberto) {
          // Veio do Início para continuar um Pix que ficou aberto: retoma do ponto em que parou.
          const v = await fetch(`/api/pedidos/${encodeURIComponent(pedidoAberto)}`, { cache: 'no-store' })
            .then((r) => (r.ok ? (r.json() as Promise<VisaoPedido>) : null))
            .catch(() => null);
          if (v) {
            setVisao(v);
            const t = v.inicioJornada ? new Date(v.inicioJornada).getTime() : Date.now();
            setInicio(t);
            destinoInicial.current =
              v.estado === 'AGUARDANDO_PAGAMENTO' ? 'pix' : v.estado === 'CONCLUIDO' ? 'recibo' : v.final ? 'falha' : 'acompanhando';
            seguirDaIntro();
            return;
          }
        }
        if (d.usuario && veioDoInicio) {
          // Compra nova a partir do Início: o cronômetro começa agora (o toque em "Investir").
          const t = Date.now();
          setInicio(t);
          fimRef.current = null;
          try {
            sessionStorage.setItem(CHAVE_INICIO, String(t));
          } catch {
            /* ok */
          }
          destinoInicial.current = 'valor';
        } else {
          // Quem já tem acesso (sessão aberta ou acesso guardado neste aparelho, ex.: depois de "Sair")
          // pula a apresentação, mas confirma de novo que é a mesma pessoa.
          destinoInicial.current = d.usuario || lerAcesso() ? 'entrar' : 'abertura';
        }
        seguirDaIntro();
      })
      .catch(() => {
        destinoInicial.current = 'abertura';
        seguirDaIntro();
      });
  }, [router, seguirDaIntro, veioDoInicio, pedidoAberto, sessao]);

  // Parâmetros de preço da sessão (o palco pode ligar o "Exemplo do guia"): a prévia da tela Valor
  // usa exatamente os mesmos números que o servidor vai usar no pedido. Relê a cada vez que a tela abre.
  useEffect(() => {
    if (etapa !== 'valor') return;
    let vivo = true;
    fetch(`/api/config${sessao ? `?s=${encodeURIComponent(sessao)}` : ''}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((c: { parametros?: Parametros }) => {
        if (vivo && c.parametros) setParametros(c.parametros);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [etapa, sessao]);

  // "Voltar" do celular ou do navegador: volta uma etapa da jornada.
  const pedidoRef = useRef<PedidoCriado | null>(null);
  const visaoRef = useRef<VisaoPedido | null>(null);
  useEffect(() => {
    // O tratamento do "voltar" lê o estado mais recente por estas referências.
    etapaRef.current = etapa;
    pedidoRef.current = pedido;
    visaoRef.current = visao;
  }, [etapa, pedido, visao]);
  useEffect(() => {
    const aoVoltar = (e: PopStateEvent) => {
      const alvo = ((e.state as { glinaEtapa?: Etapa } | null)?.glinaEtapa ?? destinoInicial.current) as Etapa | null;
      if (!alvo) return;
      pilha.current.pop();
      const atual = etapaRef.current;
      // Depois do pagamento, voltar não reabre o Pix; e quem já tem acesso não volta para a
      // apresentação nem para "criar acesso". Nos dois casos, o voltar leva ao Início.
      const telasDeEntrada: Etapa[] = ['abertura', 'slides', 'inicio', 'sem-biometria', 'email'];
      const depoisDoPagamento = atual === 'acompanhando' || atual === 'recibo' || atual === 'falha';
      const voltandoParaEntrada = telasDeEntrada.includes(alvo) && !telasDeEntrada.includes(atual);
      if (depoisDoPagamento || voltandoParaEntrada) {
        router.push(linkInicio);
        return;
      }
      // Etapa que não faz mais sentido (ex.: Pix já pago ou desistido): pula para a anterior.
      const invalida =
        (alvo === 'confirmar' && !pedidoRef.current) ||
        (alvo === 'pix' && !(visaoRef.current?.pix && visaoRef.current.estado === 'AGUARDANDO_PAGAMENTO'));
      if (invalida) {
        window.history.back();
        return;
      }
      setErro(null);
      transicionar(() => setEtapa(alvo), 'tras');
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, [router, linkInicio]);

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
      await criarAcessoComBiometria(sessao);
      irPara('valor');
    } catch (e) {
      const nome = (e as Error)?.name ?? '';
      const msg = String((e as Error)?.message ?? '');
      if (nome === 'NotAllowedError' || /not allowed|cancel/i.test(msg)) {
        if (temBiometria === false) irPara('sem-biometria');
        else setEtapa('inicio');
        setErro('Você cancelou a confirmação. Sem problema: toque no botão de novo quando quiser.');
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
      await criarAcessoSemBiometria(sessao);
      setAcessoLocal(true);
      setEmailDoAcesso(null);
      irPara('valor');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  /** Acesso de teste por e-mail (fictício): mesmo caminho do modo sem biometria, com o e-mail como rótulo. */
  async function entrarComEmail(direto?: string) {
    const email = (direto ?? emailTexto).trim().toLowerCase();
    if (!EMAIL_DE_TESTE.test(email)) {
      setErro('Confira o e-mail: falta algo como nome@exemplo.com. Pode ser inventado, não enviamos nada.');
      return;
    }
    setErro(null);
    setOcupado(true);
    try {
      if (!inicio) comecarCronometro();
      const { voltou } = await criarAcessoPorEmail(email, sessao);
      setAcessoLocal(true);
      setEmailDoAcesso(email);
      // Mesmo e-mail de antes: é a mesma conta. Avisamos para a pessoa não achar que perdeu as cotas.
      if (voltou) setAviso('Que bom te ver de novo. As cotas que você já tem continuam no Início.');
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
      // Quem volta entra pelo Início; a compra (e o cronômetro) começa no toque em "Investir".
      router.push(linkInicio);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não conseguimos confirmar seu acesso neste aparelho.');
    } finally {
      setOcupado(false);
    }
  }

  /** Trava contra toque duplo: um pedido por toque, mesmo que o botão ainda não tenha desabilitado. */
  const criandoPedido = useRef(false);

  async function continuarComValor(novoInicio?: number) {
    if (criandoPedido.current) return;
    criandoPedido.current = true;
    setErro(null);
    setAviso(null);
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
      criandoPedido.current = false;
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!pedido) return;
    setErro(null);
    setOcupado(true);
    try {
      // Falha de teste "assinatura adulterada" (só pelo piloto do palco): o celular assina um texto com
      // um caractere trocado, como se alguém o tivesse alterado no caminho. Quem decide é o servidor,
      // que confere a assinatura sobre o texto original e recusa.
      const texto = piloto?.adulterar ? adulterarTexto(pedido.desafio.desafio) : pedido.desafio.desafio;
      const assinatura = await assinar(texto);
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

  async function conectarBanco() {
    await postar('/api/banco/conectar', {});
    setBancoConectado(true);
  }

  async function pagarNoBanco() {
    const r = await postar<{ pago: boolean; mensagem: string; avisoRecusado?: boolean }>('/api/banco/pagar', { txid: visao!.pix!.txid });
    // Banco recusou (falha "pagamento não confirmado"): a recusa fica na tela um instante; o palco
    // desliga a falha e o piloto paga de novo, agora com o banco normal, até o recibo.
    if (!r.pago && piloto && !defesaVista.current) {
      defesaVista.current = true;
      avisarDefesaAoPalco('o banco recusou e nada foi cobrado. A falha foi desligada: agora o pagamento passa.');
      setTimeout(() => setBancoAberto(false), RITMO_DO_PILOTO_MS);
    }
    if (r.pago) {
      // Atualiza o estado antes de trocar de tela (evita mostrar "ainda não recebemos").
      const atual = await fetch(`/api/pedidos/${visao!.id}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (atual) setVisao(atual as VisaoPedido);
      setBancoAberto(false);
      irPara('acompanhando');
      // Aviso falso barrado (falha "webhook forjado"): o app mostra que o Pix ainda não foi confirmado;
      // o palco desliga a falha e o piloto volta ao Pix e paga de verdade, até o recibo.
      if (r.avisoRecusado && piloto && !defesaVista.current) {
        defesaVista.current = true;
        avisarDefesaAoPalco('o aviso falso foi barrado e o pedido seguiu aguardando. A falha foi desligada: agora o Pix de verdade é pago.');
      }
    }
    return r;
  }

  // ── Piloto automático ────────────────────────────────────────────────────────────────────────
  // O palco manda { fonte: 'glina-palco', comando: 'piloto' | 'parar' }. Aceitamos só da janela que
  // contém este iframe e da mesma origem. Cada etapa chama a MESMA função do botão correspondente,
  // um segundo depois de a tela aparecer: a jornada é a de sempre, só os toques são automáticos.
  useEffect(() => {
    if (window.parent === window) return;
    function aoReceber(e: MessageEvent) {
      if (e.source !== window.parent || e.origin !== location.origin) return;
      const m = e.data as { fonte?: string; comando?: string; pagar?: boolean; email?: string; adulterar?: boolean } | undefined;
      if (m?.fonte !== 'glina-palco') return;
      if (m.comando === 'piloto') {
        defesaVista.current = false;
        setPiloto({ pagar: m.pagar !== false, email: typeof m.email === 'string' ? m.email : undefined, adulterar: m.adulterar === true });
      }
      if (m.comando === 'parar') setPiloto(null);
    }
    window.addEventListener('message', aoReceber);
    return () => window.removeEventListener('message', aoReceber);
  }, []);

  /** Desde quando o pedido está pendente na rede (o piloto chama o palco se a pendência durar). */
  const pendenteDesde = useRef<number | null>(null);
  /** A defesa já apareceu nesta reprodução: o palco desligou a falha e o piloto segue até o fim. */
  const defesaVista = useRef(false);
  /** O que o piloto "toca" em cada etapa. Atualizado a cada renderização (funções e estado atuais). */
  const acoesDoPiloto = useRef<Partial<Record<Etapa, () => void>>>({});
  useEffect(() => {
    acoesDoPiloto.current = {
      abertura: () => {
        setSlide(0);
        irPara('slides');
      },
      slides: () => (slide < ULTIMO_SLIDE ? transicionar(() => setSlide(slide + 1)) : irPara('inicio')),
      entrar: () => void entrarDeNovo(),
      inicio: () => irPara('email'),
      'sem-biometria': () => irPara('email'),
      email: () => {
        // E-mail fixo do teste do desafio: o mesmo e-mail volta à mesma conta neste navegador, então as
        // cotas das reproduções se somam no Início (e, da segunda vez, o app diz "que bom te ver de novo").
        // O ensaio "Perdi o celular" manda um e-mail próprio, para a conta ser só daquele ensaio.
        const email = piloto?.email ?? EMAIL_DO_PILOTO;
        setEmailTexto(email);
        void entrarComEmail(email);
      },
      valor: () => void continuarComValor(),
      confirmar: () => void confirmar(),
      pix: () => setBancoAberto(true),
      // Depois de uma defesa que deixa o pedido aguardando (aviso falso, banco recusou), volta ao Pix.
      acompanhando: () => {
        if (defesaVista.current && visao?.estado === 'AGUARDANDO_PAGAMENTO') irPara('pix', 'tras');
      },
    };
  });

  useEffect(() => {
    if (!piloto) return;
    const encerrar = (mensagem: string) => {
      avisarFimDoPiloto(mensagem);
      setPiloto(null);
    };
    // Rede fora do ar: a defesa é o próprio aviso de "dinheiro protegido". A rede só volta quando a falha
    // é desligada; então, mostrado o aviso, o palco desliga a falha e o registro retoma sozinho até o recibo.
    // Se a pendência for só uma resposta perdida, a nova tentativa conclui em poucos segundos: por isso
    // espera um pouco (contando desde a primeira vez que ficou pendente) antes de chamar o palco.
    if (etapa === 'acompanhando' && (visao?.estado === 'EMISSAO_PENDENTE' || (visao?.estado === 'EMITINDO' && pendenteDesde.current))) {
      pendenteDesde.current ??= Date.now();
      if (defesaVista.current) return;
      const resta = Math.max(0, 4000 - (Date.now() - pendenteDesde.current));
      const t = setTimeout(() => {
        defesaVista.current = true;
        avisarDefesaAoPalco('o app avisou que o dinheiro está protegido. A falha foi desligada: a rede volta e o registro termina sozinho.');
      }, resta);
      return () => clearTimeout(t);
    }
    pendenteDesde.current = null;
    if (etapa === 'recibo' || etapa === 'falha' || erro) {
      const mensagem = etapa === 'recibo' ? 'recibo na tela.' : etapa === 'falha' ? 'o app mostrou o que aconteceu.' : 'o app mostrou um aviso.';
      const t = setTimeout(() => encerrar(mensagem), 0);
      return () => clearTimeout(t);
    }
    // Esperando: chamada em andamento, banco aberto (ele avança sozinho) ou Pix que deve vencer.
    if (ocupado || bancoAberto || (etapa === 'pix' && !piloto.pagar)) return;
    const acao = acoesDoPiloto.current[etapa];
    if (!acao) return;
    const t = setTimeout(acao, RITMO_DO_PILOTO_MS);
    return () => clearTimeout(t);
  }, [piloto, etapa, slide, ocupado, bancoAberto, erro, visao?.estado]);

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
          try {
            sessionStorage.removeItem(CHAVE_INICIO);
          } catch {
            /* ok */
          }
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

  /** "Não é você?": apaga o acesso deste navegador e recomeça como um usuário novo. */
  async function usarOutroAcesso() {
    setOcupado(true);
    try {
      await fetch('/api/sessao', { method: 'DELETE' });
    } catch {
      /* sem conexão: o acesso local é apagado mesmo assim */
    }
    esquecerAcesso();
    setVoltouAgora(false);
    setOcupado(false);
    setSlide(0);
    irPara('abertura', 'tras');
  }

  /** Pix vencido: gera outro pedido com o mesmo valor, já com o cronômetro zerado. */
  function gerarNovoPix() {
    const t = comecarCronometro();
    setCopiado(false);
    continuarComValor(t);
  }

  /** Compra nova, com o cronômetro zerado ("Investir de novo", "Tentar de novo"). */
  function recomecar(direcao: Direcao = 'frente', avisoNaTela: string | null = null) {
    comecarCronometro();
    setErro(null);
    // As limpezas acontecem dentro da transição, para a tela antiga não "piscar" vazia antes de sair.
    transicionar(() => {
      setCopiado(false);
      setPedido(null);
      setVisao(null);
      setAviso(avisoNaTela);
      setVoltouAgora(true); // a tela Valor ganha "← Voltar" para o Início
      setEtapa('valor');
    }, direcao);
    try {
      if (pilha.current.length) {
        window.history.replaceState({ ...(window.history.state ?? {}), glinaEtapa: 'valor' }, '');
        pilha.current[pilha.current.length - 1] = 'valor';
      }
    } catch {
      /* ok */
    }
  }

  /** "Desistir (nada foi cobrado)": encerra a cobrança no servidor e volta para o valor. */
  async function desistir() {
    const id = visao?.id;
    setOcupado(true);
    try {
      if (id) await postar(`/api/pedidos/${id}/desistir`, {});
    } catch {
      /* se falhar, a cobrança vence sozinha em poucos minutos; nada é cobrado do mesmo jeito */
    } finally {
      setOcupado(false);
    }
    recomecar('tras', 'Pix cancelado. Nada foi cobrado.');
  }

  const cronometro = ['criando', 'valor', 'confirmar', 'pix', 'acompanhando'].includes(etapa) ? inicio : null;

  // ───────── telas ─────────

  if (etapa === 'carregando') {
    return <IntroGlina aoTerminar={fimDaIntro} />;
  }

  // Abertura: marca da Glina e, no topo do bloco grafite, o mesmo mapa-múndi de pontos do palco
  // (os pontos se juntam e formam os continentes): investimento no exterior, sem precisar dizer.
  if (etapa === 'abertura') {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
        <div className="flex flex-1 flex-col px-[26px]" style={{ paddingTop: 'max(28px, env(safe-area-inset-top))' }}>
          <div className="flex items-start justify-between gap-3">
            <TresBarras />
            <SeletorIdiomaAvulso claro />
          </div>
          <div className="min-h-10 flex-1" />
          <span className="l-editorial">Do Pix à cota em 60 segundos</span>
          <h1 className="mt-4">
            <LogoGlina altura={112} />
            <span className="sr-only">Glina</span>
          </h1>
          <span className="mb-8 mt-1 font-marca text-[42px] font-normal leading-[1.05] tracking-[-0.04em] text-[#6C6A66]">fundo global</span>
        </div>
        <div className="l-escuro flex flex-col gap-4 px-[26px]" style={{ paddingBottom: 'max(26px, env(safe-area-inset-bottom))' }}>
          <div className="relative -mx-[26px] h-[160px]" aria-hidden>
            <MapaDePontos alfa={0.85} duracaoMs={3200} centralizar espacoMinimo={3.5} />
          </div>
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
          {/* Quem perdeu o aparelho chega aqui num celular novo, sem acesso: o caminho tem de estar já na primeira tela. */}
          <Link
            href={'/app/recuperar' + (sessao ? `?s=${sessao}` : '')}
            className="-mt-2 py-1 text-center text-[15px] text-[#ABA59A] underline underline-offset-4"
            data-testid="perdi-celular-abertura"
          >
            Perdi meu celular
          </Link>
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
        tom: 'com o rosto ou a digital.',
        texto: 'Sem senha para decorar. O seu celular é a chave.',
      },
      {
        titulo: 'Só você move',
        tom: 'suas cotas.',
        texto: 'Nenhum resgate acontece sem você confirmar no seu celular.',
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

  // Quem já tem acesso: sem apresentação, só a confirmação do rosto.
  if (etapa === 'entrar') {
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col">
          <Titulo
            sub={
              emailDoAcesso
                ? `Seu acesso de teste (${emailDoAcesso}) continua guardado neste navegador.`
                : acessoLocal
                  ? 'Seu acesso de demonstração continua guardado neste navegador.'
                  : 'Seu acesso continua guardado neste celular.'
            }
          >
            Que bom te ver
            <br />
            <span className="tom">de novo.</span>
          </Titulo>
          {erro ? (
            <FalaDaLina pose="pensando">{erro}</FalaDaLina>
          ) : (
            <FalaDaLina pose="ola">{acessoLocal ? 'Toque em Entrar para continuar.' : 'Confirme com o seu rosto ou digital para continuar.'}</FalaDaLina>
          )}
          <div className="mt-auto space-y-3 pt-8">
            <button className="botao-principal" onClick={entrarDeNovo} disabled={ocupado} data-testid="entrar">
              {ocupado ? <Carregando texto={acessoLocal ? 'Entrando…' : 'Confirme no seu celular…'} /> : 'Entrar'}
            </button>
            <button className="block w-full py-2 text-center text-[16px] text-tinta-suave underline underline-offset-4" onClick={usarOutroAcesso} disabled={ocupado}>
              Não é você? Usar outro acesso
            </button>
            <Link href="/app/recuperar" className="block w-full py-1 text-center text-[16px] text-tinta-suave underline underline-offset-4" data-testid="perdi-celular">
              Perdi meu celular
            </Link>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'inicio' || etapa === 'criando') {
    return (
      <Moldura cronometro={cronometro} voltar={etapa === 'inicio' ? () => irPara('slides', 'tras') : undefined}>
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={1} />
          <Titulo sub="Seu rosto ou sua digital cria uma chave que fica só no seu celular. Sem senha para criar nem decorar.">
            Primeiro, seu acesso.
            <br />
            <span className="tom">Leva 5 segundos.</span>
          </Titulo>
          {/* Se algo der errado aqui (ex.: a pessoa cancelou a confirmação), quem avisa é a própria Lina. */}
          {erro ? (
            <FalaDaLina pose="pensando">{erro}</FalaDaLina>
          ) : (
            <FalaDaLina pose="ola">{AVISO_CHAVE[sistema]}</FalaDaLina>
          )}
          <div className="mt-auto space-y-3 pt-8">
            <button className="botao-principal" onClick={() => experimentar()} disabled={etapa === 'criando'} data-testid="experimentar">
              {etapa === 'criando' ? <Carregando texto="Confirme no seu celular…" /> : 'Criar meu acesso'}
            </button>
            {/* O e-mail de teste fica à vista (pedido da mentoria): quem avalia no computador acha o
                caminho sem procurar. "Já tenho acesso" vira link, porque só serve a quem já criou o
                acesso antes, por exemplo num iPhone novo com a mesma conta Apple. */}
            <button className="botao-secundario" onClick={() => irPara('email')} disabled={etapa === 'criando' || ocupado} data-testid="usar-email">
              Testar com e-mail
            </button>
            <button
              className="block w-full py-1 text-center text-[16px] text-tinta-suave underline underline-offset-4"
              onClick={entrarDeNovo}
              disabled={etapa === 'criando' || ocupado}
              data-testid="ja-tenho-acesso"
            >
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
            <p>No celular, com rosto ou digital, a experiência é a completa: abra este endereço no Safari ou no Chrome.</p>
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
            <button className="botao-secundario" onClick={() => irPara('email')}>
              Testar com e-mail
            </button>
            <button className="block w-full py-1 text-center text-[16px] text-tinta-suave underline underline-offset-4" onClick={() => experimentar(true)}>
              Tentar com rosto ou digital
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'email') {
    const valido = EMAIL_DE_TESTE.test(emailTexto.trim());
    return (
      <Moldura voltar={() => irPara('inicio', 'tras')} cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={1} />
          <Titulo sub="Qualquer e-mail serve, até um inventado: não enviamos nada. Com o mesmo e-mail, você volta para a mesma conta.">
            Entrar com e-mail.
            <br />
            <span className="tom">Só para o teste.</span>
          </Titulo>
          <form
            className="mt-1"
            onSubmit={(e) => {
              e.preventDefault();
              entrarComEmail();
            }}
          >
            <label htmlFor="email-teste" className="l-rotulo mb-1.5 block text-tinta-suave">
              Seu e-mail
            </label>
            <input
              id="email-teste"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="voce@exemplo.com"
              value={emailTexto}
              onChange={(e) => {
                setEmailTexto(e.target.value);
                if (erro) setErro(null);
              }}
              className="w-full border-[1.5px] border-tinta bg-transparent px-4 py-3.5 text-[19px] text-tinta outline-none placeholder:text-tinta-suave/60 focus:border-pessego-700"
              data-testid="email"
            />
            {erro && (
              <div className="mt-3">
                <Aviso tom="erro">{erro}</Aviso>
              </div>
            )}
            <details className="mt-5 border-l-2 border-pessego-700 pl-3 text-[15px] leading-snug text-tinta" data-testid="por-que-rosto">
              <summary className="cursor-pointer font-semibold">Por que o normal é o rosto ou a digital?</summary>
              <ul className="mt-2 space-y-2 text-tinta-suave">
                <li>
                  <b className="text-tinta">Com o rosto,</b> a chave que autoriza suas cotas nasce no seu celular e nunca sai dele. Nem a Glina consegue usá-la.
                </li>
                <li>
                  <b className="text-tinta">Com e-mail,</b> essa chave fica guardada neste navegador. Serve para conhecer o app, mas quem usar este aparelho poderia agir por você.
                </li>
                <li>
                  <b className="text-tinta">Por isso,</b> no app de verdade o e-mail serve só para avisos. Comprar e resgatar sempre pedem você.
                </li>
              </ul>
            </details>
            <div className="mt-4">
              <FalaDaLina pose="explicando">O resto é igual: você confere o texto, paga o Pix e recebe o recibo.</FalaDaLina>
            </div>
            <div className="mt-6 space-y-3">
              <button type="submit" className="botao-principal" disabled={ocupado || !valido} data-testid="continuar-email">
                {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar com este e-mail'}
              </button>
              <button type="button" className="botao-secundario" onClick={() => irPara('inicio', 'tras')}>
                Prefiro usar rosto ou digital
              </button>
            </div>
          </form>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'valor') {
    const centavos = reaisParaCentavos(valorTexto);
    const previa = previaLocal(centavos, parametros);
    const minimo = minimoDe(parametros);
    return (
      <Moldura
        cronometro={cronometro}
        voltar={veioDoInicio || voltouAgora ? () => router.push(linkInicio) : undefined}
        base={
          <BaseEscura fixa>
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="l-rotulo">Você recebe</span>
                <div className="flex items-baseline">
                  <Numero texto={previa ? formatarCotas(previa.cotasMicro) : '—'} tamanho={46} />
                  <span className="ml-2 font-display text-[19px]">cotas</span>
                </div>
              </div>
              {previa && (
                <span className="pb-1.5 text-right text-[13.5px] leading-snug text-[#ABA59A]">
                  Cada cota vale
                  <br />
                  {formatarDolares(previa.parametros.valorCotaCentavosUsd).replace(',00', '')}
                </span>
              )}
            </div>
            <button
              className="botao-principal claro"
              onClick={() => continuarComValor()}
              disabled={ocupado || !previa}
              data-testid="continuar-valor"
            >
              {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar'}
            </button>
          </BaseEscura>
        }
      >
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={2} />
          <label className="block">
            <span className="l-rotulo">Quanto você investe</span>
            <div className="mt-1 flex items-baseline gap-1 border-b-[1.5px] border-tinta pb-1 focus-within:border-pessego-500">
              <span className="l-numero text-[34px] text-tinta-suave">R$</span>
              <input
                inputMode="decimal"
                value={valorTexto}
                onChange={(e) => {
                  setAviso(null);
                  setValorTexto(e.target.value.replace(/[^\d.,]/g, '').replace(/^0+(?=\d)/, ''));
                }}
                className="l-numero w-full min-w-0 bg-transparent text-[60px] text-tinta outline-none"
                data-testid="valor"
                aria-label="Valor em reais"
              />
            </div>
          </label>
          <span className="mt-2 text-[16px] text-tinta-suave">
            Toque no valor para mudar. Mínimo {formatarReais(minimo).replace(',00', '')}.
          </span>
          {aviso && (
            <div className="mt-3">
              <Aviso>{aviso}</Aviso>
            </div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {VALORES_RAPIDOS.map((v) => (
              <button
                key={v}
                onClick={() => {
                  setAviso(null);
                  setValorTexto((v / 100).toLocaleString('pt-BR'));
                }}
                className={`border-[1.5px] py-2.5 font-display text-[16px] font-medium ${
                  centavos === v ? 'border-tinta bg-tinta text-creme-100' : 'border-cacau-300 text-tinta'
                }`}
              >
                {formatarReais(v).replace(',00', '')}
              </button>
            ))}
          </div>
          {previa ? (
            <CaminhoDoDinheiro previa={previa} />
          ) : (
            <div className="mt-6">
              <Aviso>
                {centavos > VALOR_MAXIMO_CENTAVOS
                  ? `O máximo por pessoa nesta demonstração é ${formatarReais(VALOR_MAXIMO_CENTAVOS).replace(',00', '')}. Escolha um valor menor.`
                  : `Escolha um valor a partir de ${formatarReais(minimo).replace(',00', '')} para ver quanto você recebe.`}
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
    return (
      <Moldura cronometro={cronometro} voltar={() => irPara('valor', 'tras')}>
        <div className="surgir flex flex-1 flex-col">
          <Etapas atual={3} />
          <Titulo rotulo="Antes de pagar">
            Confira o que você
            <br />
            <span className="tom">está autorizando.</span>
          </Titulo>
          {/* O texto assinado é o centro da tela: é exatamente isso que a confirmação com o rosto autoriza. */}
          <section className="border-[1.5px] border-tinta p-4" aria-labelledby="autorizacao">
            <h2 id="autorizacao" className="l-rotulo mb-2 text-pessego-700">
              O texto que você assina
            </h2>
            <p translate="no" className="text-[19px] leading-snug text-tinta" data-testid="texto-consentimento">
              {semQuebra(pedido.texto)}
            </p>
            <GlosaAssinada texto={pedido.texto} className="text-tinta" />
          </section>
          <div className="mt-5">
            <FalaDaLina pose="explicando">
              {emailDoAcesso
                ? 'Você entrou com e-mail de teste, então esta confirmação fica guardada neste navegador. No app de verdade, você confirmaria com o rosto ou a digital.'
                : 'Essa confirmação fica guardada como prova de que foi você quem pediu.'}
            </FalaDaLina>
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={confirmar} disabled={ocupado} data-testid="confirmar">
              {ocupado ? <Carregando texto="Confirmando…" /> : 'Confirmar'}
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
          <Titulo sub="Toque em pagar e confirme no seu banco, sem sair daqui. Se preferir, copie o código Pix.">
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
            <button className="block w-full py-1 text-center text-[15px] text-tinta-suave underline underline-offset-4" onClick={desistir} disabled={ocupado}>
              Desistir (nada foi cobrado)
            </button>
          </div>
        </div>
        {bancoAberto && (
          <BancoFicticio
            txid={visao.pix.txid}
            valorCentavos={visao.valorCentavos}
            conectado={bancoConectado}
            aoConectar={conectarBanco}
            aoFechar={() => setBancoAberto(false)}
            aoPagar={pagarNoBanco}
            automatico={!!piloto}
          />
        )}
      </Moldura>
    );
  }

  if (etapa === 'acompanhando' && visao) {
    const e = visao.estado;
    const pago = ['PAGO', 'EMITINDO', 'EMISSAO_PENDENTE', 'CONCLUIDO'].includes(e);
    const pendente = e === 'EMISSAO_PENDENTE';
    const cotas = visao.cotasMicro / MICRO;
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo
            sub={
              pendente
                ? 'O registro está demorando um pouco mais que o normal.'
                : pago
                  ? 'Agora estamos registrando suas cotas. Leva alguns segundos.'
                  : 'Você pode deixar esta tela aberta.'
            }
          >
            {pago ? 'Recebemos' : 'Quase'}
            <br />
            <span className="tom">{pago ? 'seu Pix.' : 'lá…'}</span>
          </Titulo>
          <div className="l-escuro -mx-[22px] px-[22px] py-5">
            {/* Enquanto o registro está parado, as linhas ficam apagadas: as cotas ainda não chegaram. */}
            <div className={`h-[120px] transition-opacity duration-500 ${pendente ? 'opacity-30' : ''}`}>
              {pago && <HachurasDePontos alturas={linhasDasCotas(cotas, 120)} cor="#F4F2ED" espessura={3} altura={120} duracaoMs={1500} />}
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-t-[1.5px] border-[#8A6E4C] pt-2.5">
              <span className="l-rotulo text-[#ABA59A]">{pendente ? 'Suas cotas chegam assim que o registro voltar' : 'Cada linha que aparece é uma cota chegando'}</span>
              {escalaCotas(cotas).porLinha > 1 && <span className="shrink-0 text-[13px] text-[#ABA59A]">1 linha = {escalaCotas(cotas).porLinha} cotas</span>}
            </div>
          </div>
          <ol className="mt-5" data-testid="progresso">
            <Passo estado={pago ? 'feito' : 'agora'}>Pagamento recebido</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : pago ? 'agora' : 'depois'}>Registrando as cotas no seu nome</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : 'depois'}>Recibo pronto</Passo>
          </ol>
          {pendente && (
            <div className="mt-5">
              <FalaDaLina pose="pensando">
                <b>Seu dinheiro está protegido.</b> Recebemos o Pix, mas o registro está demorando. Seguimos tentando sozinhos, e você não
                precisa pagar de novo.
              </FalaDaLina>
              <p className="mt-4 text-[15px] leading-snug text-tinta-suave">Pode fechar esta tela: suas cotas aparecem no Início assim que o registro terminar.</p>
              <Link className="botao-secundario mt-3" href={linkInicio}>
                Ir para o início
              </Link>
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
            <p className={`mt-1.5 text-[14px] ${segundos > 60 ? 'text-erro' : 'text-tinta-suave'}`}>
              {segundos > 60
                ? `Passou da meta de 60 s em ${(segundos - 60).toFixed(1).replace('.', ',')} s. Cada traço é um segundo.`
                : `Cada traço é um segundo. Meta: 60 s. Esta compra levou ${segundos.toFixed(1).replace('.', ',')} s.`}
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
          <Link className="botao-principal" href={linkInicio}>
            Ir para o início
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <Link className="botao-secundario text-[15px]" href={`/recibo/${visao.id}`}>
              Guardar recibo
            </Link>
            <button className="botao-secundario text-[15px]" onClick={() => recomecar()}>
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
          ? { texto: 'Voltar ao início', onClick: () => router.push(linkInicio) }
          : { texto: 'Tentar de novo', onClick: () => recomecar() };
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col" data-testid="falha">
          <Titulo>
            {caso.titulo}
            <br />
            <span className="tom">{caso.tom}</span>
          </Titulo>
          {/* A explicação da Lina já diz o que aconteceu; a mensagem do servidor só aparece quando não há explicação. */}
          <FalaDaLina pose="pensando">{caso.explicacao ?? visao.mensagem}</FalaDaLina>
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
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={acao.onClick} disabled={ocupado}>
              {ocupado ? <Carregando texto="Preparando…" /> : acao.texto}
            </button>
            {caso.acao !== 'inicio' && (
              <Link className="botao-secundario" href={linkInicio}>
                Voltar ao início
              </Link>
            )}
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

/** O que o celular vai perguntar ao criar o acesso, em cada sistema (o iPhone é o caminho principal). */
const AVISO_CHAVE: Record<Sistema, React.ReactNode> = {
  iphone: (
    <>
      O iPhone vai perguntar se pode salvar uma <b>chave-senha</b>. É só tocar em <b>Continuar</b>.
    </>
  ),
  android: (
    <>
      O celular vai perguntar se pode salvar uma <b>chave de acesso</b> na sua conta Google. É só confirmar com a <b>digital</b>.
    </>
  ),
  outro: (
    <>
      O navegador vai pedir para criar uma <b>chave de acesso</b>. É só confirmar com a digital, o rosto ou o PIN do aparelho.
    </>
  ),
};

/** Prévia calculada no próprio celular, com os mesmos parâmetros do servidor. Fora dos limites, null. */
function previaLocal(centavos: number, parametros: Parametros): Previa | null {
  try {
    return calcularPrevia(centavos, parametros);
  } catch {
    return null;
  }
}

/**
 * O caminho do dinheiro. Na tela, o resumo que a pessoa precisa para decidir: quanto paga,
 * quanto custa e quanto recebe, numa moeda só. A conta completa, na ordem real do cálculo
 * (IOF em reais → conversão → taxa em dólar → cotas), fica em "Ver a conta passo a passo".
 * A régua tem 100 linhas, cada uma 1% do que a pessoa paga, com os custos em destaque.
 */
function CaminhoDoDinheiro({ previa }: { previa: Previa }) {
  const p = previa.parametros;
  // Tudo em reais e fechando de cabeça: paga − IOF − tarifa = vai para o fundo.
  const taxaEmReais = previa.taxaCentavos;
  const fundoEmReais = previa.fundoCentavos;
  const custos = previa.iofCentavos + taxaEmReais;
  const pct = (centavos: number) => (100 * centavos) / previa.valorCentavos;
  const pctIof = pct(previa.iofCentavos);
  const pctTaxa = pct(taxaEmReais);
  const linhasIof = previa.iofCentavos > 0 ? Math.max(1, Math.round(pctIof)) : 0;
  const linhasTaxa = taxaEmReais > 0 ? Math.max(1, Math.round(pctTaxa)) : 0;
  const linhasFundo = Math.max(0, 100 - linhasIof - linhasTaxa);
  const COR = { fundo: '#241F1B', iof: '#A0805A', taxa: '#B8502F' };
  const cores = [
    ...Array.from({ length: linhasFundo }, () => COR.fundo),
    ...Array.from({ length: linhasIof }, () => COR.iof),
    ...Array.from({ length: linhasTaxa }, () => COR.taxa),
  ];
  // Os custos ficam um pouco mais altos: separam visualmente o que vai para o fundo do que é cobrado.
  const alturas = cores.map((c) => (c === COR.fundo ? 30 : 38));
  const porcento = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const iofTexto = `${(p.iofBps / 100).toLocaleString('pt-BR')}%`;

  return (
    <div className="mt-6">
      <div className="border-t-[1.5px] border-tinta">
        <div className="flex items-baseline justify-between gap-4 border-b border-cacau-300 py-3">
          <span className="l-rotulo">Você paga</span>
          <Numero texto={formatarReais(previa.valorCentavos)} tamanho={24} />
        </div>
        <div className="border-b border-cacau-300 py-3">
          <div className="flex items-baseline justify-between gap-4">
            <span className="l-rotulo text-erro">Custos · {porcento(pctIof + pctTaxa)}</span>
            <Numero texto={`− ${formatarReais(custos)}`} tamanho={24} className="text-erro" />
          </div>
          <div className="mt-1 text-[14.5px] leading-snug text-tinta-suave">
            IOF {iofTexto}: {formatarReais(previa.iofCentavos)} · Tarifa da operação: {formatarReais(taxaEmReais)}
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3">
          <span className="l-rotulo">Vai para o fundo</span>
          <Numero texto={`≈ ${formatarReais(fundoEmReais)}`} tamanho={28} />
        </div>
      </div>

      <div className="mt-2">
        <Hachuras alturas={alturas} cores={cores} espessura={2} altura={38} />
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
          <Legenda cor={COR.fundo} texto={`Fundo ${porcento(100 - pctIof - pctTaxa)}`} />
          <Legenda cor={COR.iof} texto={`IOF ${porcento(pctIof)}`} />
          <Legenda cor={COR.taxa} texto={`Tarifa ${porcento(pctTaxa)}`} />
        </div>
        <p className="mt-1 text-[14px] text-tinta-suave">Cada linha, 1% do que você paga.</p>
      </div>

      <details className="mt-4 border-t border-cacau-300 pt-3">
        <summary className="cursor-pointer select-none text-[16px] font-medium">Ver a conta passo a passo</summary>
        <ol className="mt-2">
          <PassoConta sinal="" rotulo="Você paga" saldo={formatarReais(previa.valorCentavos)} />
          <PassoConta sinal="−" rotulo={`IOF (${iofTexto})`} valor={formatarReais(previa.iofCentavos)} saldo={formatarReais(previa.liquidoCentavos)} />
          <PassoConta
            sinal="→"
            rotulo={`Em dólar (R$ ${formatarCambio(p.cambioMilesimos)} por dólar)`}
            saldo={formatarDolares(previa.dolaresCentavos)}
          />
          <PassoConta
            sinal="−"
            rotulo="Tarifa da operação"
            nota="Valor fixo por compra, para enviar o dinheiro ao exterior e registrar suas cotas."
            valor={formatarDolares(previa.taxaCentavosUsd)}
            saldo={formatarDolares(previa.investidoCentavosUsd)}
          />
          <PassoConta
            sinal="÷"
            rotulo={`Cada cota vale ${formatarDolares(p.valorCotaCentavosUsd)}`}
            saldo={`${formatarCotas(previa.cotasMicro)} cotas`}
            ultimo
          />
        </ol>
        <p className="mt-2 text-[13.5px] text-tinta-suave">
          Valores fictícios da simulação ({p.nome === 'exemplo-guia' ? 'exemplo do guia oficial, sem custos' : 'catálogo do Hacklab'}).
        </p>
      </details>
    </div>
  );
}

function PassoConta({
  sinal,
  rotulo,
  valor,
  saldo,
  nota,
  ultimo,
}: {
  sinal: string;
  rotulo: string;
  valor?: string;
  saldo: string;
  nota?: string;
  ultimo?: boolean;
}) {
  return (
    <li className={`grid grid-cols-[18px_1fr_auto] gap-x-2 py-2.5 ${ultimo ? '' : 'border-b border-cacau-300'}`}>
      <span className="font-numero text-[17px] font-semibold text-tinta">{sinal}</span>
      <span className="text-[15.5px] leading-snug">
        {rotulo}
        {valor && <span className="block font-numero text-[15px] text-pessego-700">{valor}</span>}
        {nota && <span className="mt-0.5 block text-[13.5px] text-tinta-suave">{nota}</span>}
      </span>
      <span className="self-end font-numero text-[17px] font-medium tabular-nums">{saldo}</span>
    </li>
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
      <span className="l-rotulo text-[#ABA59A]">Rosto ou digital · biometria do seu celular</span>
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

/** Ritmo do piloto automático: uma tela a cada 1,5 s. A reprodução inteira (falha e desfecho) cabe em
 *  meio minuto, devagar o bastante para quem avalia ver a peça acender no diagrama. */
const RITMO_DO_PILOTO_MS = 1500;

/** E-mail que o piloto automático digita no acesso por e-mail. */
const EMAIL_DO_PILOTO = 'testedesafio@glina.com';

/** Troca o último caractere do desafio (hex): o mesmo pedido, um texto diferente. */
function adulterarTexto<T extends string>(desafio: T): T {
  const ultimo = desafio.slice(-1);
  return (desafio.slice(0, -1) + (ultimo === '0' ? '1' : '0')) as T;
}

/** Conta ao palco que a defesa apareceu: ele desliga a falha e o piloto segue até o desfecho. */
function avisarDefesaAoPalco(mensagem: string) {
  try {
    window.parent.postMessage({ fonte: 'glina-piloto', estado: 'defesa', mensagem }, location.origin);
  } catch {
    /* fora do palco: nada a fazer */
  }
}

/** Conta ao palco que o piloto terminou (o palco só escuta mensagens vindas deste iframe). */
function avisarFimDoPiloto(mensagem: string) {
  try {
    window.parent.postMessage({ fonte: 'glina-piloto', estado: 'fim', mensagem }, location.origin);
  } catch {
    /* fora do palco: nada a fazer */
  }
}
