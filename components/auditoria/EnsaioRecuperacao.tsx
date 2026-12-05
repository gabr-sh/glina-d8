'use client';

// Ensaio ao vivo de "Perdi o celular": dois celulares emulados lado a lado, o antigo (que vai ser
// perdido) e o novo, com o roteiro explicado ao lado e o registro do servidor embaixo.
//
// Nada é encenado: os dois celulares são o app de verdade, cada um com a própria sessão e as
// próprias chaves (lib/cliente/aparelho.ts), falando com o mesmo servidor. O ensaio só "toca" nos
// botões do app, os mesmos que a pessoa tocaria, e espera o app responder. O que muda é o que o
// servidor decide: o pedido, as aprovações, a espera com as cotas bloqueadas e a troca da chave.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IphoneEscalado, Registro } from './pecas';
import { passosAoVivo } from './arquitetura';
import { CABECALHO_APARELHO, nomeDaJanela, type AparelhoDoEnsaio } from '@/lib/cliente/aparelho';
import { novoCodigo, type AoVivo } from './useAoVivo';

const ETAPAS = [
  { id: 'preparar', titulo: 'O investidor compra cotas', explica: 'No celular antigo, a jornada de sempre: e-mail de teste, Pix e cotas na carteira.' },
  {
    id: 'ativar',
    titulo: 'Ativa a recuperação de emergência',
    explica: 'Escolhe 3 guardiões: a chave de emergência (um arquivo só dele), a pessoa de confiança e a Verificação Glina. Quem autoriza é a chave do próprio celular.',
  },
  { id: 'perder', titulo: 'Perde o celular', explica: 'E também a conta Apple ou Google, onde a passkey estava. O celular antigo continua por aí, com a sessão aberta.' },
  { id: 'pedir', titulo: 'Pede a recuperação num celular novo', explica: 'Já na primeira tela, "Perdi meu celular". O celular novo cria uma chave nova e informa a conta. Nada muda ainda.' },
  {
    id: 'guardioes',
    titulo: '2 de 3 guardiões aprovam',
    explica: 'A Verificação Glina confere a identidade de novo e a pessoa de confiança aprova. A Glina sozinha nunca chega ao quórum, e nenhum guardião consegue mover as cotas.',
  },
  {
    id: 'bloqueio',
    titulo: 'Espera com as cotas bloqueadas',
    explica: 'Durante a espera ninguém resgata. O celular antigo vê o alerta e, se o pedido for de um golpista, cancela. Espera de teste: 10 segundos, só neste ensaio; no produto, 72 horas.',
  },
  { id: 'troca', titulo: 'A chave é trocada', explica: 'Depois da espera, a chave nova entra e a perdida sai, na mesma operação. Mesmo endereço, mesmas cotas.' },
  { id: 'entrar', titulo: 'Acesso restaurado', explica: 'O celular novo vê as mesmas cotas. O antigo perde até a sessão que estava aberta.' },
] as const;

type Fatos = {
  email?: string;
  conta?: string;
  cotasAntes?: string;
  cotasDepois?: string;
  aprovaram?: string[];
  esperaSegundos?: number;
  estadoFinal?: string;
};

const NOME_GUARDIAO: Record<string, string> = { glina: 'a Verificação Glina', confianca: 'a pessoa de confiança', emergencia: 'a chave de emergência' };

type Estado = 'preparando' | 'pronto' | 'rodando' | 'fim' | 'golpe-barrado' | 'erro';

class Interrompido extends Error {}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function EnsaioRecuperacao({ vivo, aoFechar }: { vivo: AoVivo; aoFechar: () => void }) {
  const antigo = useRef<HTMLIFrameElement>(null);
  const novo = useRef<HTMLIFrameElement>(null);
  const [estado, setEstado] = useState<Estado>('preparando');
  const [etapa, setEtapa] = useState(-1);
  const [erro, setErro] = useState<string | null>(null);
  const [perdido, setPerdido] = useState(false);
  const [semAcesso, setSemAcesso] = useState(false);
  const [contagem, setContagem] = useState<string | null>(null);
  /** O que o ensaio observou, para o resumo no fim (lido dos celulares e do servidor, não escrito à mão). */
  const [fatos, setFatos] = useState<Fatos>({});
  const [rodada, setRodada] = useState(0);
  const [tela, setTela] = useState({ l: 1440, a: 900 });
  const ativo = useRef(true);
  const golpe = useRef(false);
  const geracao = useRef(0);
  const sessao = vivo.sessao;
  const url = useCallback((caminho: string) => `${caminho}${caminho.includes('?') ? '&' : '?'}s=${sessao}`, [sessao]);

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

  // Antes de cada rodada: os dois aparelhos começam vazios (sem sessão e sem chave guardada).
  useEffect(() => {
    ativo.current = true;
    let vale = true;
    (async () => {
      for (const a of ['antigo', 'novo'] as AparelhoDoEnsaio[]) {
        await fetch('/api/sessao', { method: 'DELETE', headers: { [CABECALHO_APARELHO]: a } }).catch(() => {});
        try {
          for (const k of Object.keys(localStorage)) if (k.endsWith('@' + a)) localStorage.removeItem(k);
        } catch {
          /* navegação privada */
        }
      }
      if (vale) setEstado('pronto');
    })();
    return () => {
      vale = false;
      ativo.current = false;
    };
  }, [rodada]);

  // ── O roteiro ────────────────────────────────────────────────────────────────────────────
  async function rodar() {
    // ── O que o ensaio sabe fazer num celular: esperar, tocar, digitar e trocar de página ─────────
    // Cada rodada tem o seu número: uma rodada antiga (fechada ou recomeçada) para no próximo passo.
    const g = ++geracao.current;
    const checar = () => {
      if (!ativo.current || g !== geracao.current) throw new Interrompido();
    };
    async function esperar(r: React.RefObject<HTMLIFrameElement | null>, testid: string, ms = 60_000) {
      const fim = Date.now() + ms;
      for (;;) {
        checar();
        const el = r.current?.contentDocument?.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
        if (el && !(el as HTMLButtonElement).disabled) return el;
        if (Date.now() > fim) throw new Error(`O app não mostrou "${testid}" a tempo.`);
        await pausa(300);
      }
    }
    /** Espera a primeira de várias telas (em qualquer dos dois celulares). */
    async function esperarUma(alvos: [React.RefObject<HTMLIFrameElement | null>, string][], ms = 60_000) {
      const fim = Date.now() + ms;
      for (;;) {
        checar();
        for (const [r, testid] of alvos) if (r.current?.contentDocument?.querySelector(`[data-testid="${testid}"]`)) return testid;
        if (Date.now() > fim) throw new Error(`O app não mostrou "${alvos.map((a) => a[1]).join('" nem "')}" a tempo.`);
        await pausa(300);
      }
    }
    async function esperarSumir(r: React.RefObject<HTMLIFrameElement | null>, testid: string, ms = 60_000) {
      const fim = Date.now() + ms;
      while (r.current?.contentDocument?.querySelector(`[data-testid="${testid}"]`)) {
        checar();
        if (Date.now() > fim) throw new Error(`O app não avançou depois de "${testid}".`);
        await pausa(300);
      }
    }
    async function esperarTexto(r: React.RefObject<HTMLIFrameElement | null>, texto: string, ms = 30_000) {
      const fim = Date.now() + ms;
      for (;;) {
        checar();
        if (r.current?.contentDocument?.body?.innerText.toLowerCase().includes(texto.toLowerCase())) return;
        if (Date.now() > fim) throw new Error(`O app não mostrou "${texto}" a tempo.`);
        await pausa(300);
      }
    }
    async function tocar(r: React.RefObject<HTMLIFrameElement | null>, testid: string, ms?: number) {
      const el = await esperar(r, testid, ms);
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await pausa(900); // dá tempo de ver o que vai ser tocado
      checar();
      el.click();
    }
    async function digitar(r: React.RefObject<HTMLIFrameElement | null>, testid: string, valor: string) {
      const el = (await esperar(r, testid)) as HTMLInputElement;
      const janela = r.current!.contentWindow as (Window & typeof globalThis) | null;
      if (!janela) throw new Error('O celular fechou.');
      // Campo controlado pelo React: muda o valor pelo "setter" nativo e avisa com um evento de digitação.
      Object.getOwnPropertyDescriptor(janela.HTMLInputElement.prototype, 'value')!.set!.call(el, valor);
      el.dispatchEvent(new janela.Event('input', { bubbles: true }));
      await pausa(600);
    }
    function abrir(r: React.RefObject<HTMLIFrameElement | null>, caminho: string) {
      return new Promise<void>((ok) => {
        const f = r.current;
        if (!f) return ok();
        f.addEventListener('load', () => ok(), { once: true });
        f.contentWindow?.location.replace(url(caminho));
      });
    }
    function esperarPiloto(ms: number) {
      return new Promise<string>((ok, falha) => {
        const t = setTimeout(() => {
          window.removeEventListener('message', ouvir);
          falha(new Error('A compra no celular antigo demorou demais.'));
        }, ms);
        function ouvir(e: MessageEvent) {
          if (e.origin !== location.origin || e.source !== antigo.current?.contentWindow) return;
          const m = e.data as { fonte?: string; estado?: string; mensagem?: string } | undefined;
          if (m?.fonte !== 'glina-piloto' || m.estado !== 'fim') return;
          clearTimeout(t);
          window.removeEventListener('message', ouvir);
          ok(m.mensagem ?? '');
        }
        window.addEventListener('message', ouvir);
      });
    }


    setEstado('rodando');
    setErro(null);
    golpe.current = false;
    const email = `ensaio.${novoCodigo().toLowerCase()}@exemplo.com`;
    setFatos({ email });
    const cotasNa = (r: React.RefObject<HTMLIFrameElement | null>) =>
      r.current?.contentDocument?.querySelector('[data-testid="total-cotas"]')?.textContent?.trim() || undefined;
    let idPedido: string | null = null;
    const situacaoDoPedido = async () => {
      if (!idPedido) return null;
      const r = await fetch(`/api/recuperacao/${encodeURIComponent(idPedido)}`, { cache: 'no-store' }).catch(() => null);
      return r?.ok ? ((await r.json()) as { conta?: string; aprovacoes: string[]; esperaSegundos?: number; esperaDeTeste?: boolean; estado: string }) : null;
    };
    try {
      await vivo.ligarFalha(); // nenhuma outra falha ligada nesta sessão

      setEtapa(0);
      await esperar(antigo, 'abertura');
      const fimDaCompra = esperarPiloto(180_000);
      antigo.current?.contentWindow?.postMessage({ fonte: 'glina-palco', comando: 'piloto', pagar: true, email }, location.origin);
      const msg = await fimDaCompra;
      if (!msg.includes('recibo')) throw new Error(`A compra não terminou: ${msg}`);
      await pausa(1500);

      setEtapa(1);
      await abrir(antigo, '/app/acesso');
      await tocar(antigo, 'ativar-recuperacao');
      await esperar(antigo, 'kit-emergencia', 120_000);
      await pausa(2000);

      setEtapa(2);
      await abrir(antigo, '/app/cotas');
      await esperar(antigo, 'total-cotas', 30_000);
      setFatos((f) => ({ ...f, cotasAntes: cotasNa(antigo) }));
      setPerdido(true);
      await pausa(3000);

      setEtapa(3);
      await tocar(novo, 'perdi-celular-abertura');
      await digitar(novo, 'recuperar-conta', email);
      await tocar(novo, 'pedir-recuperacao');
      await esperar(novo, 'recuperacao-andamento', 60_000);
      try {
        idPedido = (JSON.parse(localStorage.getItem('glina-recuperacao-v1@novo') ?? 'null') as { id?: string } | null)?.id ?? null;
      } catch {
        idPedido = null;
      }
      await pausa(1500);

      setEtapa(4);
      await tocar(novo, 'verificar-identidade');
      await esperarSumir(novo, 'verificar-identidade', 90_000);
      await tocar(novo, 'simular-confianca');
      // Com uma espera curta (testes), a troca pode acontecer antes de a tela da espera aparecer.
      await esperarUma([[novo, 'recuperacao-espera'], [novo, 'recuperacao-concluida']], 120_000);

      setEtapa(5);
      await abrir(antigo, '/app/cotas');
      await esperarUma([[antigo, 'alerta-recuperacao-inicio'], [novo, 'recuperacao-concluida']], 30_000);

      // A espera corre no servidor. Enquanto isso, dá para simular o golpe: o celular antigo cancela.
      for (;;) {
        checar();
        if (golpe.current) {
          await abrir(antigo, '/app/acesso');
          await tocar(antigo, 'cancelar-recuperacao');
          await esperar(novo, 'recuperacao-cancelada', 60_000);
          const sit = await situacaoDoPedido();
          await abrir(antigo, '/app/cotas');
          await esperar(antigo, 'total-cotas', 30_000);
          setFatos((f) => ({ ...f, conta: sit?.conta, aprovaram: sit?.aprovacoes, esperaSegundos: sit?.esperaSegundos, cotasDepois: cotasNa(antigo), estadoFinal: sit?.estado }));
          setPerdido(false);
          setEstado('golpe-barrado');
          return;
        }
        const doc = novo.current?.contentDocument;
        setContagem(doc?.querySelector('[data-testid="contagem-recuperacao"]')?.textContent ?? null);
        if (doc?.querySelector('[data-testid="recuperacao-concluida"]')) break;
        await pausa(500);
      }
      setContagem(null);

      setEtapa(6);
      await pausa(2500);

      setEtapa(7);
      await tocar(novo, 'entrar-recuperado');
      await esperar(novo, 'investir', 30_000);
      await esperar(novo, 'total-cotas', 30_000);
      const sit = await situacaoDoPedido();
      setFatos((f) => ({ ...f, conta: sit?.conta, aprovaram: sit?.aprovacoes, esperaSegundos: sit?.esperaSegundos, cotasDepois: cotasNa(novo), estadoFinal: sit?.estado }));
      antigo.current?.contentWindow?.location.reload();
      await esperarTexto(antigo, 'entre primeiro');
      setSemAcesso(true);
      setEtapa(8);
      setEstado('fim');
    } catch (e) {
      if (e instanceof Interrompido) return;
      setErro((e as Error).message);
      setEstado('erro');
    }
  }

  function deNovo() {
    geracao.current += 1;
    setEstado('preparando');
    setEtapa(-1);
    setPerdido(false);
    setSemAcesso(false);
    setContagem(null);
    setFatos({});
    setRodada((r) => r + 1);
  }

  const passos = useMemo(() => passosAoVivo(vivo.painel, vivo.telas), [vivo.painel, vivo.telas]);
  const larguraCelular = Math.max(220, Math.min(380, (tela.l - 520) / 2));
  const alturaCelular = tela.a - 150;
  const montar = estado !== 'preparando';

  return (
    <div className="rolagem-creme fixed inset-0 z-[80] overflow-auto bg-[#151311]/[0.97] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Ensaio ao vivo: perdi o celular" data-testid="ensaio-recuperacao">
      <div className="mx-auto flex min-h-full max-w-[1600px] flex-col gap-4 p-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Ensaio ao vivo · nível difícil · sessão {sessao}</div>
            <h2 className="mt-1 font-display text-[24px] font-semibold text-creme-50">Perdi o celular: dois aparelhos, a mesma conta</h2>
            <p className="mt-1 max-w-[760px] text-[13.5px] leading-snug text-cacau-300">
              Os dois celulares são o app de verdade, cada um com a própria sessão e a própria chave, falando com o mesmo servidor. O ensaio só toca nos
              botões; quem decide o que acontece é o servidor.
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
            {montar && <iframe key={`a-${rodada}`} ref={antigo} name={nomeDaJanela('antigo')} src={url('/app')} title="Celular antigo" className="absolute inset-0 h-full w-full border-0" />}
          </Aparelho>
          <Aparelho
            rotulo="Celular novo"
            selo={etapa >= 7 ? { texto: 'com a chave nova', cor: '#A9C6A1' } : etapa >= 3 ? { texto: 'sem acesso ainda', cor: '#D9B07A' } : { texto: 'ainda na caixa', cor: '#8A847B' }}
            largura={larguraCelular}
            alturaMax={alturaCelular}
          >
            {montar && <iframe key={`n-${rodada}`} ref={novo} name={nomeDaJanela('novo')} src={url('/app')} title="Celular novo" className="absolute inset-0 h-full w-full border-0" />}
            {etapa < 3 && <div className="absolute inset-0 z-10 bg-[#0d0c0a]/80" aria-hidden />}
          </Aparelho>

          <aside className="rolagem-creme cartao-palco flex w-[min(100%,440px)] flex-col gap-3 overflow-auto p-4" style={{ maxHeight: alturaCelular + 40 }}>
            <ol className="flex flex-col gap-1.5" data-testid="ensaio-etapas">
              {ETAPAS.map((e, i) => {
                const feito = i < etapa || (estado === 'fim' && i <= etapa);
                const agora = i === etapa && estado === 'rodando';
                return (
                  <li key={e.id} className={`border-l-2 px-3 py-1.5 ${agora ? 'border-pessego-400 bg-pessego-500/[0.12]' : feito ? 'border-[#7FA37A]' : 'border-white/10'}`}>
                    <div className={`text-[13.5px] font-semibold ${agora ? 'text-creme-50' : feito ? 'text-[#A9C6A1]' : 'text-cacau-500'}`}>
                      {feito ? '✓' : agora ? '●' : '○'} {i + 1}. {e.titulo}
                      {e.id === 'bloqueio' && <span className="ml-2 text-[11px] font-normal uppercase tracking-[0.1em] text-[#D9B07A]">teste · 10 s</span>}
                      {agora && e.id === 'bloqueio' && contagem ? <span className="ml-2 font-numero tabular-nums text-[#D9B07A]">{contagem}</span> : null}
                    </div>
                    {agora && <p className="mt-0.5 text-[12.5px] leading-snug text-cacau-300">{e.explica}</p>}
                  </li>
                );
              })}
            </ol>

            {estado === 'pronto' && (
              <button type="button" onClick={rodar} className="min-h-[44px] bg-pessego-500 px-4 font-display text-[14px] font-semibold text-tinta hover:bg-pessego-400" data-testid="ensaio-comecar">
                ▶ Começar o ensaio
              </button>
            )}
            {estado === 'preparando' && <p className="text-[13px] text-cacau-300">Limpando os dois aparelhos…</p>}
            {estado === 'rodando' && etapa === 5 && (
              <button
                type="button"
                onClick={() => (golpe.current = true)}
                className="min-h-[40px] px-4 text-left text-[13px] font-semibold text-[#E39A80] ring-1 ring-[#E39A80]/50 hover:bg-[#E39A80]/10"
                data-testid="ensaio-golpe"
              >
                E se o pedido for de um golpista? Cancelar pelo celular antigo
              </button>
            )}
            {(estado === 'fim' || estado === 'golpe-barrado') && <Resumo fatos={fatos} golpe={estado === 'golpe-barrado'} />}
            {estado === 'erro' && (
              <p className="border-l-2 border-[#E39A80] pl-3 text-[13px] leading-snug text-[#E39A80]" data-testid="ensaio-erro">
                {erro}
              </p>
            )}
            {(estado === 'fim' || estado === 'golpe-barrado' || estado === 'erro') && (
              <button type="button" onClick={deNovo} className="min-h-[40px] px-4 text-[13px] text-creme-100 ring-1 ring-white/20 hover:bg-white/5">
                ↻ Ensaiar de novo
              </button>
            )}

            <div className="mt-1 min-h-0 flex-1">
              <div className="mb-1.5 text-[11px] uppercase tracking-[0.12em] text-cacau-500">O que o servidor registrou</div>
              <Registro passos={passos} alto={220} vazio="Nada ainda. Toque em Começar." />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Aparelho({
  rotulo,
  selo,
  apagado = false,
  largura,
  alturaMax,
  children,
}: {
  rotulo: string;
  selo: { texto: string; cor: string };
  apagado?: boolean;
  largura: number;
  alturaMax: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="font-semibold text-creme-50">{rotulo}</span>
        <span className="px-2 py-0.5 text-[11.5px] ring-1" style={{ color: selo.cor, borderColor: selo.cor, boxShadow: `inset 0 0 0 1px ${selo.cor}55` }}>
          {selo.texto}
        </span>
      </div>
      <div className={`transition-[filter] duration-700 ${apagado ? 'grayscale-[0.7]' : ''}`}>
        <IphoneEscalado largura={largura} alturaMax={alturaMax}>
          {children}
        </IphoneEscalado>
      </div>
    </div>
  );
}

/** O fim do ensaio, em linguagem simples: o que aconteceu, com os números que os celulares mostraram. */
function Resumo({ fatos, golpe }: { fatos: Fatos; golpe: boolean }) {
  const daConta = fatos.conta ? `da conta ${fatos.conta}` : 'da conta';
  const aprovaram = (fatos.aprovaram ?? []).map((p) => NOME_GUARDIAO[p] ?? p);
  const espera = fatos.esperaSegundos ? `${fatos.esperaSegundos} s de espera de teste (no produto, 72 h)` : 'a espera';
  const linhas = golpe
    ? [
        `Alguém pediu para trocar a chave ${daConta} e ${aprovaram.length ? `${aprovaram.join(' e ')} aprovaram` : 'os guardiões aprovaram'}.`,
        `Durante ${espera}, as cotas ficaram bloqueadas: ninguém conseguia resgatar.`,
        'O celular antigo, que ainda era uma chave da conta, viu o alerta e tocou em "Não fui eu · Cancelar".',
        `Resultado: o pedido foi cancelado e nada mudou na conta. A chave do "celular novo" não entrou${fatos.cotasDepois ? `, e as ${fatos.cotasDepois} cotas continuam lá, liberadas` : ' e as cotas foram liberadas'}.`,
      ]
    : [
        `Antes: o celular antigo era a chave ${daConta}${fatos.cotasAntes ? `, com ${fatos.cotasAntes} cotas` : ''}.`,
        `O celular foi perdido. No celular novo, uma chave nova pediu a recuperação e ${aprovaram.length ? `${aprovaram.join(' e ')} aprovaram` : '2 de 3 guardiões aprovaram'} (2 de 3; a chave de emergência nem foi usada).`,
        `Durante ${espera}, as cotas ficaram bloqueadas e o celular antigo viu o alerta, podendo cancelar.`,
        'Depois da espera, a chave perdida saiu e a nova entrou, na mesma operação.',
        `Depois: o celular novo abre a mesma conta${fatos.cotasDepois ? `, com as mesmas ${fatos.cotasDepois} cotas` : ', com as mesmas cotas'}. O celular antigo perdeu até a sessão que estava aberta e agora pede para entrar.`,
      ];
  return (
    <section className="border-l-2 border-[#7FA37A] bg-[#7FA37A]/[0.08] px-3 py-2.5" data-testid={golpe ? 'ensaio-golpe-barrado' : 'ensaio-fim'}>
      <h3 className="text-[12px] uppercase tracking-[0.12em] text-[#A9C6A1]">{golpe ? 'O que aconteceu · golpe barrado' : 'O que aconteceu · acesso recuperado'}</h3>
      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[13px] leading-snug text-creme-100">
        {linhas.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] leading-snug text-cacau-300">
        {golpe
          ? 'Nenhum guardião, nem a Glina, consegue mover as cotas: o máximo que um pedido faz é esperar, e o dono pode cancelar.'
          : 'Ninguém além do investidor ganhou poder sobre as cotas: os guardiões só aprovaram a troca de uma chave por outra.'}
      </p>
    </section>
  );
}
