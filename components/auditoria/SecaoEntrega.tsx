'use client';

// Seção "Pedido × entregue": o que o desafio pediu, o que entregamos e onde conferir, com o placar
// medido em produção. Pouco texto à vista: cada item é uma linha curta com ícone e selo; o detalhe
// (como entregamos e as provas) aparece no painel ao lado, que passeia sozinho pelos itens até a
// pessoa escolher um. Os números do placar contam ao entrar na tela.

import { mostrarNoPalco, type MostrarNoPalco } from '@/components/estilos/destaque';
import { useEffect, useRef, useState } from 'react';
import { CabecalhoSecao } from './pecas';
import { virgula, type Placar } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';

type Status = 'ok' | 'parcial' | 'pendente';
type Prova = { texto: string; href: string };
type Item = {
  icone: NomeIcone;
  /** Duas a quatro palavras: o que aparece na lista. */
  curto: string;
  /** Uma linha: o essencial, sem precisar abrir. */
  resumo: string;
  /** O pedido do desafio, como foi escrito. */
  pedido: string;
  entregue: string;
  /** Para parcial/pendente: o que ainda falta, dito sem rodeio. */
  falta?: string;
  prova: Prova[];
  status: Status;
};

const GRUPOS: { nivel: string; itens: Item[] }[] = [
  {
    nivel: 'O que é esperado',
    itens: [
      {
        icone: 'rosto',
        curto: 'Entrar sem senha',
        resumo: 'Rosto, digital ou PIN. Nenhuma frase de recuperação.',
        pedido: 'Login por e-mail ou passkey, sem frase de recuperação à vista',
        entregue: 'Entrar com rosto, digital ou PIN do aparelho (passkey). Nenhuma lista de palavras, nenhuma senha.',
        prova: [
          { texto: 'celular emulado', href: '#emulador' },
          { texto: 'lib/autenticacao.ts', href: `${REPO}/blob/main/lib/autenticacao.ts` },
        ],
        status: 'ok',
      },
      {
        icone: 'camadas',
        curto: 'Carteira invisível',
        resumo: 'A conta nasce em segundo plano. A palavra “carteira” não aparece.',
        pedido: 'Carteira criada em segundo plano',
        entregue: 'A passkey vira dona de uma conta inteligente que já tem endereço antes de existir na rede. A palavra “carteira” não aparece.',
        prova: [
          { texto: 'raio-x ao vivo', href: '#emulador' },
          { texto: 'docs/CUSTODIA-E-ACESSO.md', href: `${REPO}/blob/main/docs/CUSTODIA-E-ACESSO.md` },
        ],
        status: 'ok',
      },
      {
        icone: 'raio',
        curto: '1 Pix → 1 emissão',
        resumo: 'Webhook assinado e idempotente. Repetir não duplica.',
        pedido: 'Pix simulado confirmado por webhook: 1 Pix → 1 emissão',
        entregue: 'Webhook assinado (HMAC), idempotente pelo endToEndId, reivindicação atômica da emissão e barreira no contrato.',
        prova: [
          { texto: 'falha: webhook repetido', href: '#falhas' },
          { texto: 'docs/PIX-SIMULADO.md', href: `${REPO}/blob/main/docs/PIX-SIMULADO.md` },
        ],
        status: 'ok',
      },
      {
        icone: 'caneta',
        curto: 'Assinar em português',
        resumo: 'O texto que a pessoa lê é o texto que ela assina.',
        pedido: 'Mensagem legível em português antes de qualquer assinatura',
        entregue: '“Eu autorizo a compra de …” e “Eu autorizo o resgate de … cotas”: o texto lido é exatamente o texto assinado, e o servidor confere.',
        prova: [
          { texto: 'falha: assinatura adulterada', href: '#falhas' },
          { texto: 'lib/servicos/resgates.ts', href: `${REPO}/blob/main/lib/servicos/resgates.ts` },
        ],
        status: 'ok',
      },
      {
        icone: 'recibo',
        curto: 'Recibo e cronômetro',
        resumo: 'Link público da transação. Mediana e p90 medidos.',
        pedido: 'Recibo final e jornada cronometrada',
        entregue: 'Recibo com o que foi pago, quantas cotas e o link público da transação. Cronômetro no app e placar com mediana e p90.',
        prova: [
          { texto: 'placar abaixo', href: '#placar' },
          { texto: 'docs/MEDICAO-60S.md', href: `${REPO}/blob/main/docs/MEDICAO-60S.md` },
        ],
        status: 'ok',
      },
      {
        icone: 'escudo',
        curto: 'Casos de falha',
        resumo: 'Os 3 pedidos e mais 9, para ligar ao vivo.',
        pedido: 'Testes dos casos de falha: não confirmado, rede indisponível, webhook repetido',
        entregue: 'Os três e mais nove: fora de ordem, forjado, valor divergente, vencido, queda após envio, rejeição, simultâneas, reinício do servidor, phishing.',
        prova: [
          { texto: 'Tente quebrar', href: '#falhas' },
          { texto: 'docs/TESTES-DE-FALHA.md', href: `${REPO}/blob/main/docs/TESTES-DE-FALHA.md` },
        ],
        status: 'ok',
      },
      {
        icone: 'volta',
        curto: 'Resgate assinado',
        resumo: '6 verificações no registro público antes de pagar.',
        pedido: 'O caminho de volta: resgate assinado em português',
        entregue: 'A Lina interrompe, explica que a decisão é só do investidor, e a custódia confere o registro público em 6 verificações antes de pagar.',
        prova: [
          { texto: 'Minhas cotas, no celular emulado', href: '#emulador' },
          { texto: 'tests/unit/resgate.test.ts', href: `${REPO}/blob/main/tests/unit/resgate.test.ts` },
        ],
        status: 'ok',
      },
      {
        icone: 'pessoas',
        curto: 'Pessoas e vídeo',
        resumo: '4 pessoas gravadas no próprio iPhone, todas até o recibo.',
        pedido: 'Usuários fictícios, tempo medido e vídeo cronometrado',
        entregue: 'Cadastro e banco fictícios e tempo medido em cada jornada. 4 pessoas gravadas no próprio iPhone chegaram ao recibo: primeira compra em 63,7 s e 75,7 s, compra seguinte em 14,9 s.',
        prova: [
          { texto: 'Testado com pessoas', href: '#pessoas' },
          { texto: 'docs/MEDICAO-60S.md', href: `${REPO}/blob/main/docs/MEDICAO-60S.md` },
        ],
        status: 'ok',
      },
    ],
  },
  {
    nivel: 'Nível difícil',
    itens: [
      {
        icone: 'chip',
        curto: 'Conta inteligente',
        resumo: 'Passkey como dona. O investidor nunca paga taxa de rede.',
        pedido: 'Conta inteligente com passkey',
        entregue: 'Coinbase Smart Account na Base Sepolia, com a passkey como dona e taxa de rede patrocinada (o investidor nunca paga “gás”).',
        prova: [{ texto: 'docs/ARQUITETURA.md', href: `${REPO}/blob/main/docs/ARQUITETURA.md` }],
        status: 'ok',
      },
      {
        icone: 'chave',
        curto: 'Recuperação de acesso',
        resumo: '2 de 3 guardiões, espera com cotas bloqueadas, troca da chave.',
        pedido: 'Recuperação de acesso',
        entregue:
          'Segundo aparelho como outra dona da conta e recuperação por contrato (GlinaRecoveryController): 2 de 3 guardiões, espera de 72 h com as cotas bloqueadas, cancelamento e troca da chave perdida na mesma transação. Os guardiões não movem cotas.',
        prova: [
          { texto: 'falha: perdi o celular', href: '#falhas' },
          { texto: 'docs/glina-recovery-settlement.md', href: `${REPO}/blob/main/docs/glina-recovery-settlement.md` },
        ],
        status: 'ok',
      },
      {
        icone: 'atomo',
        curto: 'Liquidação atômica',
        resumo: 'Aprovação e emissão na mesma transação. Ou tudo, ou nada.',
        pedido: 'Liquidação atômica',
        entregue:
          'Aprovação de elegibilidade e emissão na mesma transação, só com as atestações de compliance e de pagamento. O Pix fica em saldo segregado até a emissão estar num bloco final; falha definitiva vira devolução rastreada ao Pix original.',
        prova: [
          { texto: 'falha: liquidação atômica', href: '#falhas' },
          { texto: 'docs/glina-recovery-settlement.md', href: `${REPO}/blob/main/docs/glina-recovery-settlement.md` },
        ],
        status: 'ok',
      },
    ],
  },
];

const TODOS = GRUPOS.flatMap((g) => g.itens);

// Cada cartão mostra a prova do que afirma (retorno da mentoria: "vocês dizem, mas não mostram").
// "Ver acontecer" leva ao ponto exato da página e marca onde olhar; "Ver no código" abre a linha ou o
// teste no GitHub. Onde não há o que ver na página, fica só o código: nada de prova encenada.
const ALEM: { icone: NomeIcone; titulo: string; texto: string; acontecer?: MostrarNoPalco; codigo: { texto: string; href: string } }[] = [
  {
    icone: 'olho',
    titulo: 'Raio-x ao vivo',
    texto: 'Cada peça da arquitetura acende enquanto o app é usado.',
    acontecer: { alvo: 'raio-x' },
    codigo: { texto: 'Diagrama.tsx', href: `${REPO}/blob/main/components/auditoria/Diagrama.tsx` },
  },
  {
    icone: 'raio',
    titulo: 'Caos sob demanda',
    texto: 'Falhas que a banca liga e confere no sistema real.',
    acontecer: { alvo: 'falha', falha: 'duplicado' },
    codigo: { texto: 'teste "Tente quebrar"', href: `${REPO}/blob/main/tests/e2e/tente-quebrar.spec.ts` },
  },
  {
    icone: 'cofre',
    titulo: 'Custódia verificada',
    texto: 'O resgate só é pago depois de conferir o registro público.',
    acontecer: {
      alvo: 'registro',
      linha: 'Custódia conferindo o registro público',
      aviso: 'Esta linha aparece quando alguém resgata: no celular ao lado, 2 minutos depois de uma compra, toque em Resgatar.',
    },
    codigo: { texto: 'verificarECustodiar', href: `${REPO}/blob/main/lib/servicos/resgates.ts#L186` },
  },
  {
    icone: 'texto',
    titulo: 'Linter anti-jargão',
    texto: 'O build falha se uma tela usar termo técnico.',
    codigo: { texto: 'passo no CI', href: `${REPO}/blob/main/.github/workflows/ci.yml#L41-L42` },
  },
  {
    icone: 'cadeado',
    titulo: 'Contra golpe',
    texto: 'Assinatura feita em site falso é recusada.',
    codigo: { texto: 'teste com site falso', href: `${REPO}/blob/main/tests/unit/dinheiro-pix-assinatura.test.ts#L87` },
  },
  {
    icone: 'pausa',
    titulo: 'Intervenção pública',
    texto: 'A Glina só pode pausar o fundo, com motivo na rede.',
    codigo: { texto: 'pausarPorOrdemRegulatoria', href: `${REPO}/blob/main/contracts/contracts/CotaGlina.sol#L234-L239` },
  },
];

const SELO: Record<Status, { texto: string; cor: string; fundo: string }> = {
  ok: { texto: 'entregue', cor: '#A9C6A1', fundo: 'rgba(127,163,122,0.14)' },
  parcial: { texto: 'parcial', cor: '#D9B07A', fundo: 'rgba(217,176,122,0.14)' },
  pendente: { texto: 'em andamento', cor: '#D9B07A', fundo: 'rgba(217,176,122,0.10)' },
};

const TEMPO_POR_ITEM = 6000;

/** `numero` acompanha a navegação: vira "03" quando a seção Pessoas está escondida. */
export function SecaoEntrega({ placar, numero = '04' }: { placar: Placar | null; numero?: string }) {
  const ok = TODOS.filter((l) => l.status === 'ok').length;
  const parciais = TODOS.filter((l) => l.status === 'parcial').length;
  const pendentes = TODOS.filter((l) => l.status === 'pendente').length;

  const [refLista, listaVista] = useNaTela<HTMLDivElement>(0.25);
  const [escolhido, setEscolhido] = useState(0);
  // O painel passeia sozinho pelos itens (só em tela larga, onde o detalhe fica ao lado) até a pessoa
  // escolher um. Passar o mouse por cima pausa, para dar tempo de ler.
  const [passeio, setPasseio] = useState(true);
  const [pausado, setPausado] = useState(false);
  const largo = useTelaLarga();
  const rodando = passeio && !pausado && listaVista && largo && !reduzMovimento();

  useEffect(() => {
    if (!rodando) return;
    const t = setTimeout(() => setEscolhido((i) => (i + 1) % TODOS.length), TEMPO_POR_ITEM);
    return () => clearTimeout(t);
  }, [rodando, escolhido]);

  const escolher = (i: number) => {
    setPasseio(false);
    setEscolhido((atual) => (atual === i && !largo ? -1 : i));
  };

  let indice = -1;

  return (
    <section id="entrega" className="pt-16">
      <CabecalhoSecao numero={numero} rotulo="Pedido × entregue" titulo={<>O que o desafio pediu e onde conferir cada coisa.</>} />

      {/* Resumo em um olhar: o anel com um gomo por item, na cor do status. */}
      <div ref={refLista} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8">
        <div onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}>
          <div className="cartao-palco flex items-center gap-5 p-5">
            <AnelEntrega visto={listaVista} />
            <div className="min-w-0">
              <div className="font-display text-[22px] font-medium leading-tight text-creme-50">
                {ok === TODOS.length ? `Todos os ${TODOS.length} itens entregues` : `${ok} de ${TODOS.length} entregues por completo`}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[12.5px]">
                <Pilula status="ok">{ok} entregues</Pilula>
                {parciais > 0 && <Pilula status="parcial">{parciais} parciais</Pilula>}
                {pendentes > 0 && <Pilula status="pendente">{pendentes} em andamento</Pilula>}
              </div>
              {parciais + pendentes > 0 ? (
                <p className="mt-2 text-[13px] text-cacau-500">Os parciais dizem exatamente o que falta.</p>
              ) : (
                <p className="mt-2 text-[13px] text-cacau-500">Toque num item para ver como foi entregue e onde conferir.</p>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-4" data-testid="lista-entrega">
            {GRUPOS.map((g) => (
              <div key={g.nivel}>
                <div className="mb-1.5 flex items-center gap-3 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-pessego-400">
                  {g.nivel}
                  <span className="h-px flex-1 bg-white/10" />
                </div>
                <ul className="space-y-1">
                  {g.itens.map((item) => {
                    indice++;
                    const i = indice;
                    const ativo = escolhido === i;
                    return (
                      <li key={item.curto} className={`revelar ${listaVista ? 'visto' : ''}`} style={{ transitionDelay: `${i * 45}ms` }}>
                        <button
                          type="button"
                          onClick={() => escolher(i)}
                          aria-expanded={ativo}
                          className={`item-entrega group relative flex w-full items-center gap-3 overflow-hidden px-3 py-2.5 text-left ring-1 transition-colors ${
                            ativo ? 'bg-white/[0.07] ring-pessego-400/50' : 'ring-white/[0.07] hover:bg-white/[0.04] hover:ring-white/15'
                          }`}
                        >
                          <span
                            className={`grid h-9 w-9 shrink-0 place-items-center transition-colors ${ativo ? 'bg-pessego-500 text-creme-50' : 'bg-white/[0.05] text-pessego-300 group-hover:text-creme-50'}`}
                          >
                            <Icone nome={item.icone} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-semibold leading-tight text-creme-50">{item.curto}</span>
                            <span className="block truncate text-[12.5px] text-cacau-500">{item.resumo}</span>
                          </span>
                          <SeloStatus status={item.status} />
                          {/* Barrinha de tempo do passeio automático */}
                          {ativo && rodando && <span key={i} className="tempo-entrega absolute inset-x-0 bottom-0 h-[2px] origin-left bg-pessego-400" style={{ animationDuration: `${TEMPO_POR_ITEM}ms` }} />}
                        </button>
                        {/* No celular o detalhe abre logo abaixo do item */}
                        {ativo && (
                          <div className="lg:hidden">
                            <Detalhe item={item} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-[calc(var(--altura-nav,56px)+16px)]" onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}>
            {escolhido >= 0 && <Detalhe key={escolhido} item={TODOS[escolhido]} numero={escolhido + 1} total={TODOS.length} />}
            {passeio && <p className="mt-2 text-[12px] text-cacau-500">Passando pelos itens sozinho · clique em um para fixar.</p>}
          </div>
        </div>
      </div>

      <Alem />
      <PlacarVivo placar={placar} />
    </section>
  );
}

function Detalhe({ item, numero, total }: { item: Item; numero?: number; total?: number }) {
  const selo = SELO[item.status];
  return (
    <article className="detalhe-entrega cartao-palco relative mt-1 overflow-hidden p-5 lg:mt-0 lg:p-7" data-testid="detalhe-entrega">
      {/* Ícone grande ao fundo, só como textura */}
      <span className="pointer-events-none absolute -right-6 -top-6 text-white/[0.04]" aria-hidden>
        <Icone nome={item.icone} tamanho={190} traco={1} />
      </span>
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: selo.cor, background: selo.fundo }}>
            <IconeStatus status={item.status} /> {selo.texto}
          </span>
          {numero != null && (
            <span className="font-numero text-[13px] text-cacau-500">
              {String(numero).padStart(2, '0')} / {total}
            </span>
          )}
        </div>
        <h3 className="mt-4 font-display text-[26px] font-medium leading-[1.1] tracking-[-0.02em] text-creme-50 lg:text-[32px]">{item.curto}</h3>

        <div className="mt-5 border-l-2 border-white/15 pl-4">
          <div className="text-[11px] uppercase tracking-[0.16em] text-cacau-500">O desafio pediu</div>
          <p className="mt-1 font-serifa text-[16px] italic leading-snug text-cacau-300">“{item.pedido}”</p>
        </div>
        <div className="mt-4 border-l-2 border-pessego-500 pl-4">
          <div className="text-[11px] uppercase tracking-[0.16em] text-pessego-400">Como entregamos</div>
          <p className="mt-1 text-[15px] leading-relaxed text-creme-100">{item.entregue}</p>
        </div>
        {item.falta && (
          <div className="mt-4 border-l-2 pl-4" style={{ borderColor: '#D9B07A' }}>
            <div className="text-[11px] uppercase tracking-[0.16em]" style={{ color: '#D9B07A' }}>
              O que falta
            </div>
            <p className="mt-1 text-[14px] leading-snug text-creme-200">{item.falta}</p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {item.prova.map((p) => {
            const interno = p.href.startsWith('#');
            return (
              <a
                key={p.href}
                href={p.href}
                target={interno ? undefined : '_blank'}
                rel="noreferrer"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] ring-1 transition-colors ${
                  interno ? 'text-pessego-300 ring-pessego-400/40 hover:bg-pessego-500 hover:text-creme-50' : 'font-mono text-[12px] text-cacau-300 ring-white/15 hover:bg-white/5 hover:text-creme-50'
                }`}
              >
                {/* Links internos daqui sempre sobem: o Pedido × entregue é a última seção da página. */}
                {interno ? '↑' : '↗'} {p.texto}
              </a>
            );
          })}
        </div>
      </div>
    </article>
  );
}

/** Anel com um gomo por item; os gomos acendem um a um ao entrar na tela. */
function AnelEntrega({ visto }: { visto: boolean }) {
  const n = TODOS.length;
  const r = 34;
  const circ = 2 * Math.PI * r;
  const vao = 3;
  const gomo = circ / n - vao;
  const ok = TODOS.filter((l) => l.status === 'ok').length;
  const contagem = useContagem(ok, visto);
  return (
    <div className="relative h-[92px] w-[92px] shrink-0">
      <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="46" cy="46" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="9" />
        {TODOS.map((item, i) => (
          <circle
            key={item.curto}
            cx="46"
            cy="46"
            r={r}
            fill="none"
            stroke={item.status === 'ok' ? '#7FA37A' : '#D9B07A'}
            strokeOpacity={item.status === 'pendente' ? 0.45 : 1}
            strokeWidth="9"
            strokeDasharray={`${gomo} ${circ - gomo}`}
            strokeDashoffset={-i * (gomo + vao)}
            className="gomo-anel"
            style={{ opacity: visto ? 1 : 0, transitionDelay: `${i * 70}ms` }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="l-numero text-[30px] text-creme-50">
          {contagem}
          <span className="text-[15px] text-cacau-500">/{n}</span>
        </span>
      </div>
    </div>
  );
}

function Alem() {
  const [ref, visto] = useNaTela<HTMLDivElement>(0.2);
  return (
    <div ref={ref} className="mt-14">
      <p className="l-editorial text-pessego-400">E mais</p>
      <h3 className="mt-1 font-display text-[26px] font-medium tracking-[-0.02em] text-creme-50">Além do que foi pedido</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {ALEM.map((a, i) => (
          <div key={a.titulo} className={`revelar ${visto ? 'visto' : ''}`} style={{ transitionDelay: `${i * 80}ms` }}>
          <div className="cartao-palco group relative h-full overflow-hidden p-4 transition-[translate,background-color] duration-300 hover:-translate-y-1 hover:bg-white/[0.06]">
            <span className="absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-pessego-400 transition-transform duration-500 group-hover:scale-x-100" />
            <span className="grid h-10 w-10 place-items-center bg-pessego-500/15 text-pessego-300 transition-colors group-hover:bg-pessego-500 group-hover:text-creme-50">
              <Icone nome={a.icone} />
            </span>
            <div className="mt-3 text-[15px] font-semibold leading-tight text-creme-50">{a.titulo}</div>
            <div className="mt-1 text-[13px] leading-snug text-cacau-300">{a.texto}</div>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]">
              {a.acontecer && (
                <button type="button" onClick={() => mostrarNoPalco(a.acontecer!)} className="text-pessego-300 underline decoration-pessego-300/40 underline-offset-2 hover:text-pessego-200" data-testid="ver-acontecer">
                  ↑ Ver acontecer
                </button>
              )}
              <a href={a.codigo.href} target="_blank" rel="noreferrer" className="text-cacau-300 underline decoration-white/20 underline-offset-2 hover:text-creme-100" title={a.codigo.texto}>
                ↗ Ver no código
              </a>
            </div>
          </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlacarVivo({ placar }: { placar: Placar | null }) {
  const [ref, visto] = useNaTela<HTMLDivElement>(0.25);
  const concl = placar?.jornadasConcluidas ?? 0;
  const pct = placar && concl ? Math.round((100 * placar.abaixoDe60) / concl) : null;
  const mediana = placar?.medianaSegundos ?? null;
  const p90 = placar?.p90Segundos ?? null;

  const nJornadas = useContagem(placar?.jornadasConcluidas ?? null, visto);
  const nMediana = useContagem(mediana, visto, 1);
  const nP90 = useContagem(p90, visto, 1);
  const nPct = useContagem(pct, visto);

  // Régua de 0 a 90 s com a meta em 60 s: a mediana e o p90 deslizam até o lugar.
  const ESCALA = 90;
  const pos = (s: number | null) => (s == null ? 0 : Math.min(100, (s / ESCALA) * 100));

  return (
    <div id="placar" ref={ref} className="scroll-mt-20 pt-14">
      <p className="l-editorial text-pessego-400">Placar geral · todas as sessões</p>
      <h3 className="mt-1 font-display text-[28px] font-medium tracking-[-0.02em] text-creme-50">Medido, não prometido</h3>

      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Tempo: a régua com a meta */}
        <div className="cartao-palco p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Tempo mediano do Pix à cota</div>
              <div className="l-numero mt-1 text-[56px] text-creme-50 sm:text-[68px]">
                {mediana == null ? '—' : virgula(nMediana)}
                {mediana != null && <span className="ml-1 text-[24px] text-cacau-500">s</span>}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">9 em cada 10 · p90</div>
              <div className="l-numero mt-1 text-[34px] text-creme-200">
                {p90 == null ? '—' : `${virgula(nP90)} s`}
              </div>
            </div>
          </div>
          {/* Altura extra: os rótulos dos marcadores (linha de cima) e os da escala (linha de baixo) ficam em
              faixas separadas e nunca se sobrepõem, mesmo com um marcador em cima de 0, 30 ou 90 s. */}
          <div className="relative mt-6 h-[62px]">
            <div className="absolute inset-x-0 top-5 h-[6px] bg-white/[0.07]" />
            <div className="absolute left-0 top-5 h-[6px] bg-[#7FA37A]/30" style={{ width: `${(60 / ESCALA) * 100}%` }} />
            <div className="absolute top-2 h-[30px] w-px bg-[#A9C6A1]" style={{ left: `${(60 / ESCALA) * 100}%` }} />
            <span className="absolute -top-2 -translate-x-1/2 text-[11px] font-semibold text-[#A9C6A1]" style={{ left: `${(60 / ESCALA) * 100}%` }}>
              meta 60 s
            </span>
            {p90 != null && <Marcador pos={visto ? pos(p90) : 0} cor="#cfc7b8" rotulo="p90" alem={p90 > ESCALA} />}
            {mediana != null && <Marcador pos={visto ? pos(mediana) : 0} cor="#c9a48a" rotulo="mediana" forte alem={mediana > ESCALA} />}
            <div className="absolute inset-x-0 bottom-0 flex justify-between text-[10.5px] text-cacau-500">
              <span>0 s</span>
              <span>30 s</span>
              <span className="invisible">60 s</span>
              <span>90 s</span>
            </div>
          </div>
        </div>

        {/* Dentro da meta: anel de porcentagem */}
        <div className="cartao-palco flex items-center gap-5 p-5 sm:p-6">
          <AnelPorcento pct={visto && pct != null ? pct : 0} vazio={pct == null} />
          <div>
            <div className="l-numero text-[44px] text-[#A9C6A1]">{pct == null ? '—' : `${nPct}%`}</div>
            <div className="text-[14px] text-creme-200">das jornadas dentro de 60 s</div>
            <div className="mt-2 text-[13px] text-cacau-500">
              <span className="l-numero text-[18px] text-creme-50">{placar ? nJornadas : '—'}</span> jornadas concluídas
            </div>
          </div>
        </div>
      </div>

      {/* Defesas: o que o sistema barrou de verdade */}
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Defesa icone="volta" rotulo="Webhooks repetidos bloqueados" valor={placar?.webhooksRepetidosBloqueados} visto={visto} />
        <Defesa icone="cadeado" rotulo="Webhooks forjados recusados" valor={placar?.webhooksForjadosBloqueados} visto={visto} />
        <Defesa icone="camadas" rotulo="Emissões reconciliadas" valor={placar?.emissoesReconciliadas} visto={visto} />
        <Defesa icone="escudo" rotulo="Emissões duplicadas" valor={placar?.emissoesDuplicadas} visto={visto} destaque />
      </div>
      {placar?.bancoEfemero && <p className="mt-3 text-[12px] text-[#D9B07A]/80">Banco em memória neste ambiente: o placar zera quando o servidor reinicia.</p>}
    </div>
  );
}

function Marcador({ pos, cor, rotulo, forte, alem }: { pos: number; cor: string; rotulo: string; forte?: boolean; alem?: boolean }) {
  // Perto das pontas, o rótulo encosta para dentro da régua (centralizado, ele saía do cartão).
  // Acima de 90 s o marcador fica no fim da régua e o rótulo diz que o valor passa dela.
  const lado = pos >= 88 ? 'right-0' : pos <= 12 ? 'left-0' : 'left-1/2 -translate-x-1/2';
  return (
    <div className="marcador-placar absolute top-[14px] -translate-x-1/2" style={{ left: `${pos}%` }}>
      <span className={`block rounded-full ${forte ? 'h-[18px] w-[18px]' : 'h-[12px] w-[12px] translate-y-[3px]'}`} style={{ background: cor, boxShadow: `0 0 0 4px ${cor}22` }} />
      <span className={`absolute top-[22px] ${lado} whitespace-nowrap text-[10.5px] ${forte ? 'font-semibold' : ''}`} style={{ color: cor }}>
        {alem ? `${rotulo} · acima de 90 s ›` : rotulo}
      </span>
    </div>
  );
}

function AnelPorcento({ pct, vazio }: { pct: number; vazio: boolean }) {
  const r = 38;
  const circ = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 96 96" className="h-[96px] w-[96px] shrink-0 -rotate-90" aria-hidden>
      <circle cx="48" cy="48" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" />
      {!vazio && (
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="#7FA37A"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct / 100)}
          className="arco-placar"
        />
      )}
    </svg>
  );
}

function Defesa({ icone, rotulo, valor, visto, destaque }: { icone: NomeIcone; rotulo: string; valor?: number; visto: boolean; destaque?: boolean }) {
  const n = useContagem(valor ?? null, visto);
  return (
    <div className={`cartao-palco flex items-start gap-3 p-4 ${destaque ? 'ring-1 ring-[#7FA37A]/40' : ''}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center ${destaque ? 'bg-[#7FA37A]/20 text-[#A9C6A1]' : 'bg-white/[0.05] text-pessego-300'}`}>
        <Icone nome={icone} />
      </span>
      <div className="min-w-0">
        <div className={`l-numero text-[32px] ${destaque ? 'text-[#A9C6A1]' : 'text-creme-50'}`}>{valor == null ? '—' : n}</div>
        <div className="text-[12.5px] leading-snug text-cacau-300">{rotulo}</div>
        {destaque && valor === 0 && <div className="mt-0.5 text-[11.5px] font-semibold text-[#A9C6A1]">nenhuma em todas as sessões</div>}
      </div>
    </div>
  );
}

function Pilula({ status, children }: { status: Status; children: React.ReactNode }) {
  const s = SELO[status];
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 font-semibold" style={{ color: s.cor, background: s.fundo }}>
      <IconeStatus status={status} />
      {children}
    </span>
  );
}

function SeloStatus({ status }: { status: Status }) {
  const s = SELO[status];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold" style={{ color: s.cor }} title={s.texto}>
      <IconeStatus status={status} />
      <span className="hidden sm:inline">{s.texto}</span>
    </span>
  );
}

function IconeStatus({ status }: { status: Status }) {
  if (status === 'ok')
    return (
      <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
        <circle cx="7" cy="7" r="7" fill="currentColor" opacity="0.25" />
        <path d="M4 7.2l2 2 4-4.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (status === 'parcial')
    return (
      <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
        <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7 1a6 6 0 0 1 0 12Z" fill="currentColor" />
      </svg>
    );
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.4 2" />
    </svg>
  );
}

// ——— Ícones de traço, no mesmo peso das linhas da identidade ———

type NomeIcone =
  | 'rosto'
  | 'camadas'
  | 'raio'
  | 'caneta'
  | 'recibo'
  | 'escudo'
  | 'volta'
  | 'pessoas'
  | 'chip'
  | 'chave'
  | 'atomo'
  | 'olho'
  | 'cofre'
  | 'texto'
  | 'cadeado'
  | 'pausa';

const ICONES: Record<NomeIcone, React.ReactNode> = {
  rosto: <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5V13h-1M9.5 15.5a3.5 3.5 0 0 0 5 0" />,
  camadas: <path d="M12 3 3 7.5 12 12l9-4.5L12 3ZM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5" />,
  raio: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  caneta: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" />,
  recibo: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6M9 16h3" />,
  escudo: <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3ZM8.5 12l2.5 2.5 4.5-5" />,
  volta: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  pessoas: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6" />,
  chip: <path d="M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />,
  chave: <path d="M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM10.8 12.2 20 3M16.5 6.5l2.5 2.5M14 9l2 2" />,
  atomo: (
    <>
      <circle cx="12" cy="12" r="1.6" />
      <ellipse cx="12" cy="12" rx="9" ry="3.6" />
      <ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)" />
    </>
  ),
  olho: <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />,
  cofre: <path d="M4 4h16v15H4zM6 19v2M18 19v2M14 11.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM11.5 9V7.5M17 9v5" />,
  texto: <path d="M4 6h16M4 10h10M4 14h7M14 17l2.5 2.5L21 15" />,
  cadeado: <path d="M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v2" />,
  pausa: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 9v6M14 9v6" />,
};

function Icone({ nome, tamanho = 20, traco = 1.6 }: { nome: NomeIcone; tamanho?: number; traco?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONES[nome]}
    </svg>
  );
}

// ——— Ganchos de animação ———

/** Vira true na primeira vez que o elemento aparece na tela (e fica assim). */
function useNaTela<T extends HTMLElement>(limiar = 0.2) {
  const ref = useRef<T>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || visto) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisto(true);
          obs.disconnect();
        }
      },
      { threshold: limiar },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [limiar, visto]);
  return [ref, visto] as const;
}

/** Conta de 0 até `alvo` quando `ativo` vira true; depois acompanha o valor ao vivo. */
function useContagem(alvo: number | null, ativo: boolean, casas = 0) {
  // Progresso da contagem (0 a 1). Só muda dentro do requestAnimationFrame; terminado, o número
  // mostrado é o valor ao vivo.
  const [progresso, setProgresso] = useState(0);
  const comecou = alvo != null && ativo;
  useEffect(() => {
    if (!comecou) return;
    const inicio = performance.now();
    const dur = reduzMovimento() ? 0 : 1100;
    let raf = 0;
    const passo = (t: number) => {
      const p = dur === 0 ? 1 : Math.min(1, (t - inicio) / dur);
      setProgresso(p);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [comecou]);
  if (alvo == null) return 0;
  if (progresso >= 1) return alvo;
  const fator = 10 ** casas;
  return Math.round(alvo * (1 - Math.pow(1 - progresso, 3)) * fator) / fator;
}

function useTelaLarga() {
  const [largo, setLargo] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const ver = () => setLargo(mq.matches);
    ver();
    mq.addEventListener('change', ver);
    return () => mq.removeEventListener('change', ver);
  }, []);
  return largo;
}

function reduzMovimento() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
