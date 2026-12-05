'use client';

// Raio-x da arquitetura. Recebe a lista de passos (ao vivo ou roteirizada) e:
// - acende cada peça com a cor do último passo que passou por ela (as que ainda não entraram ficam apagadas);
// - manda um pacote com etiqueta pela ligação ("R$ 1.000", "✍ assinatura", "tx 0x…") e faz a peça de
//   destino "receber" com uma onda; a última ligação usada fica com o fluxo correndo;
// - mostra no celular onde mora a chave de quem entrou (passkey no aparelho ou e-mail de teste);
// - embaixo, a esteira da rede: um bloco novo a cada ~2 s; a compra cai num bloco que fica marcado e
//   acumula blocos por cima. O recibo solta faíscas quando as cotas chegam.

import { useEffect, useRef, useState } from 'react';
import { ARESTAS, COR, NO, NOS, type NoId, type Passo, type TipoAcesso } from './arquitetura';
import { traduzir } from '@/components/Tradutor';
import { useIdioma, type Idioma } from '@/lib/cliente/idioma';

const L = 214; // largura do nó
const A = 98; // altura do nó
const VIAGEM_MS = 1450; // chegada do pacote ao destino (68% dos 2,1 s do CSS .pulso-diagrama)
const VIDA_PACOTE_MS = 2300; // depois disso o pacote sai da tela (o CSS já o apagou)

// Esteira de blocos
const BLOCO_L = 84;
const BLOCO_A = 46;
const PASSO_BLOCO = 106;
const SLOTS = 9;
const Y_ESTEIRA = 574;
const xDoSlot = (k: number) => 994 - BLOCO_L - k * PASSO_BLOCO;

type Pulso = { id: string; de: NoId; para: NoId; cor: string; carga?: string; barrado?: boolean };
type Choque = { id: string; no: NoId; atraso: number };
const BATIDA_MS = 950; // pacote barrado: momento em que bate na defesa (45% dos 2,1 s do CSS .pulso-barrado)
type Onda = { id: string; no: NoId; cor: string; atraso: number };
type Bloco = { n: number; nosso?: string };

export function Diagrama({
  passos,
  compacto = false,
  rotulo = 'Diagrama da arquitetura',
  alturaMax,
  acesso = null,
  animarInicio = true,
  ajustarAltura = false,
}: {
  passos: Passo[];
  compacto?: boolean;
  rotulo?: string;
  alturaMax?: number;
  acesso?: TipoAcesso | null;
  /** false: o que já está na lista ao montar é histórico e não anima (ex.: depois de voltar etapas). */
  animarInicio?: boolean;
  ajustarAltura?: boolean;
}) {
  // O estado de cada peça é recortado para caber ("Pix confirmado pelo web…"). O tradutor da página
  // só reconhece o texto inteiro, então a tradução acontece aqui, antes do recorte.
  const idioma = useIdioma();
  const vistos = useRef<Set<string>>(new Set());
  const jaRodou = useRef(false);
  const [pulsos, setPulsos] = useState<Pulso[]>([]);
  const [ondas, setOndas] = useState<Onda[]>([]);
  const [choques, setChoques] = useState<Choque[]>([]);
  /** Passos cujo pacote ainda está a caminho: a peça de destino só muda quando ele chega. */
  const [emTransito, setEmTransito] = useState<Set<string>>(() => new Set());
  const [gravando, setGravando] = useState(0);
  const [festa, setFesta] = useState(0);
  const [blocos, esteira] = useEsteira();
  // Timers das animações: só são cancelados ao desmontar. (O painel atualiza a cada 1 s; se cada
  // atualização cancelasse os timers, os pacotes nunca sairiam da tela.)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const depois = (ms: number, fn: () => void) => {
    timers.current = [...timers.current.slice(-30), setTimeout(fn, ms)];
  };

  // Detecta passos novos para animar (os antigos só pintam o estado).
  useEffect(() => {
    const novos = passos.filter((p) => !vistos.current.has(p.id));
    // Primeira carga com muitos passos (histórico): não dispara uma chuva de animações.
    // E, com animarInicio=false, o que já estava na lista quando o diagrama montou.
    const primeiraCarga = (vistos.current.size === 0 && novos.length > 3) || (!jaRodou.current && !animarInicio);
    jaRodou.current = true;
    for (const p of novos) vistos.current.add(p.id);
    if (primeiraCarga || novos.length === 0) return;

    const recentes = novos.slice(-4);
    const chegada = (p: Passo) => (p.de && p.de !== p.no ? (p.barrado ? BATIDA_MS : VIAGEM_MS - 150) : 0);
    const ps = recentes
      .filter((p) => p.de && p.de !== p.no)
      .map((p) => ({ id: p.id, de: p.de!, para: p.no, cor: COR[p.tom], carga: p.carga, barrado: p.barrado }));
    const os = recentes.map((p) => ({ id: p.id, no: p.no, cor: COR[p.tom], atraso: chegada(p) }));
    const cs = recentes.filter((p) => p.efeito === 'impacto' || p.barrado).map((p) => ({ id: p.id, no: p.no, atraso: chegada(p) }));
    setPulsos((atual) => [...atual, ...ps].slice(-8));
    setOndas((atual) => [...atual, ...os].slice(-8));
    if (cs.length) setChoques((atual) => [...atual.filter((c) => !cs.some((n) => n.no === c.no)), ...cs]);
    for (const p of recentes.filter((x) => x.de && x.de !== x.no)) {
      setEmTransito((atual) => new Set(atual).add(p.id));
      depois(chegada(p), () =>
        setEmTransito((atual) => {
          const n = new Set(atual);
          n.delete(p.id);
          return n;
        }),
      );
    }
    const cadeia = novos.filter((p) => p.tom === 'cadeia');
    if (cadeia.length) {
      setGravando((g) => g + 1);
      // O bloco entra quando o pacote chega à rede.
      depois(VIAGEM_MS - 150, () => esteira.gravar(cadeia[cadeia.length - 1].carga ?? 'sua operação'));
    }
    if (novos.some((p) => p.no === 'recibo' && p.tom === 'ok')) depois(VIAGEM_MS - 100, () => setFesta((f) => f + 1));
    depois(VIDA_PACOTE_MS, () => {
      setPulsos((atual) => atual.filter((x) => !ps.some((n) => n.id === x.id)));
      setOndas((atual) => atual.filter((x) => !os.some((n) => n.id === x.id)));
      setChoques((atual) => atual.filter((x) => !cs.some((n) => n.id === x.id)));
    });
     
  }, [passos, esteira, animarInicio]);

  // Quando a lista é zerada (simulação reiniciada), esquece o que já viu.
  useEffect(() => {
    if (passos.length === 0) {
      vistos.current = new Set();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinício explícito
      setPulsos([]);
      setOndas([]);
      setChoques([]);
      setEmTransito(new Set());
      esteira.limpar();
    }
  }, [passos.length, esteira]);

  // O estado das peças só conta o que já chegou; as ligações acendem quando o pacote sai.
  const chegaram = emTransito.size ? passos.filter((p) => !emTransito.has(p.id)) : passos;
  const ultimoPorNo = new Map<NoId, Passo>();
  for (const p of chegaram) ultimoPorNo.set(p.no, p);
  const ultimo = chegaram[chegaram.length - 1];
  const ultimaLigacao = [...passos].reverse().find((p) => p.de && p.de !== p.no);
  const ligacoesUsadas = new Set(passos.filter((p) => p.de).map((p) => `${p.de}>${p.no}`));
  const linkCadeia = [...passos].reverse().find((p) => p.link)?.link;
  const comecou = passos.length > 0;

  return (
    <svg
      viewBox="0 0 1000 650"
      className={`block select-none ${ajustarAltura ? '' : 'mx-auto h-auto w-full'}`}
      // ajustarAltura: a altura manda e a largura sai da proporção, sem faixas vazias dos lados (o espaço
      // que sobra à direita fica para o cronômetro).
      style={ajustarAltura && alturaMax ? { height: alturaMax, width: 'auto', maxWidth: '100%' } : alturaMax ? { maxHeight: alturaMax } : undefined}
      role="img"
      aria-label={rotulo}
    >
      <defs>
        <filter id="brilho" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <pattern id="tracos" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#8FB8D9" strokeOpacity="0.18" strokeWidth="2" />
        </pattern>
        <linearGradient id="esteira-fundo" x1="0" x2="1">
          <stop offset="0" stopColor="#8FB8D9" stopOpacity="0" />
          <stop offset="0.25" stopColor="#8FB8D9" stopOpacity="0.07" />
          <stop offset="1" stopColor="#8FB8D9" stopOpacity="0.12" />
        </linearGradient>
      </defs>

      {/* Zonas: o que fica no aparelho e o que é público */}
      <rect x="4" y="180" width="232" height="178" fill="none" stroke="#F4F2ED" strokeOpacity="0.14" strokeDasharray="4 6" />
      <text x="12" y="200" className="fill-cacau-500 text-[14px] uppercase tracking-[0.14em]">
        no aparelho
      </text>
      <rect x="758" y="186" width="236" height="168" fill="url(#tracos)" stroke="#8FB8D9" strokeOpacity="0.35" strokeDasharray="4 6" />
      <text x="766" y="346" className="text-[14px] uppercase tracking-[0.14em]" fill="#8FB8D9" fillOpacity="0.8">
        registro público
      </text>

      {/* Ligações */}
      {ARESTAS.map((a) => {
        const [de, para] = a.split('>') as [NoId, NoId];
        const n1 = NO[de];
        const n2 = NO[para];
        const usada = ligacoesUsadas.has(a) || ligacoesUsadas.has(`${para}>${de}`);
        return (
          <line
            key={a}
            x1={n1.x}
            y1={n1.y}
            x2={n2.x}
            y2={n2.y}
            stroke={usada ? '#C9A48A' : '#F4F2ED'}
            strokeOpacity={usada ? 0.45 : 0.1}
            strokeWidth={usada ? 2 : 1.5}
            strokeDasharray={usada ? undefined : '3 6'}
          />
        );
      })}

      {/* A última ligação usada: fluxo correndo no sentido da informação */}
      {ultimaLigacao && !ultimaLigacao.barrado && (
        <line
          key={`fluxo-${ultimaLigacao.id}`}
          x1={NO[ultimaLigacao.de!].x}
          y1={NO[ultimaLigacao.de!].y}
          x2={NO[ultimaLigacao.no].x}
          y2={NO[ultimaLigacao.no].y}
          stroke={COR[ultimaLigacao.tom]}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="2 14"
          className="fluxo-ativo"
        />
      )}

      {/* Nós */}
      {NOS.map((n) => {
        const p = ultimoPorNo.get(n.id);
        const cor = p ? COR[p.tom] : undefined;
        const eAgora = ultimo?.no === n.id;
        const cadeia = n.id === 'blockchain';
        const sub = n.id === 'celular' && acesso === 'email' ? 'e-mail de teste' : n.id === 'celular' && acesso === 'local' ? 'chave no navegador' : n.sub;
        const apagado = comecou && !p;
        const choque = choques.find((c) => c.no === n.id);
        const conteudo = (
          <g key={n.id} transform={`translate(${n.x - L / 2} ${n.y - A / 2})`} className="no-diagrama" style={{ opacity: apagado ? 0.42 : 1 }}>
            <g key={choque?.id ?? 'parado'} className={choque ? 'no-tremendo' : undefined} style={choque ? { animationDelay: `${choque.atraso}ms` } : undefined}>
            {eAgora && <rect x="-6" y="-6" width={L + 12} height={A + 12} fill="none" stroke={cor} strokeOpacity="0.5" filter="url(#brilho)" className="no-pulsando" />}
            <rect
              width={L}
              height={A}
              fill={cadeia ? '#1f2a33' : '#2c2924'}
              stroke={cor ?? (cadeia ? '#8FB8D9' : '#F4F2ED')}
              strokeOpacity={cor ? 1 : cadeia ? 0.45 : 0.22}
              strokeWidth={eAgora ? 2.5 : 1.5}
            />
            {p && <rect width="5" height={A} fill={cor} />}
            <text x="18" y="32" className="fill-creme-50 text-[21px] font-semibold">
              {n.icone} {n.titulo}
            </text>
            <text x="18" y="56" className="fill-cacau-300 text-[15px]">
              {sub}
            </text>
            <text x="18" y="82" fill={cor ?? '#8f8578'} className="text-[15px]">
              {p ? recortar(noIdioma(p.titulo, idioma), 24) : 'aguardando'}
            </text>
            </g>
          </g>
        );
        if (n.id === 'recibo' && linkCadeia)
          return (
            <a key={n.id} href={linkCadeia} target="_blank" rel="noreferrer" aria-label="Abrir a transação no explorador público">
              {conteudo}
              <text x={n.x} y={n.y + A / 2 + 20} textAnchor="middle" className="text-[15px] underline" fill="#8FB8D9">
                conferir no explorador ↗
              </text>
            </a>
          );
        return conteudo;
      })}

      {/* Onde mora a chave de quem entrou */}
      {acesso && <SeloDaChave key={acesso} acesso={acesso} />}

      {/* Clarão vermelho onde o problema bate */}
      {choques.map((c) => {
        const n = NO[c.no];
        return (
          <rect
            key={`choque-${c.id}`}
            x={n.x - L / 2}
            y={n.y - A / 2}
            width={L}
            height={A}
            fill="#E39A80"
            className="impacto-flash"
            style={{ animationDelay: `${c.atraso}ms` }}
          />
        );
      })}

      {/* Escudo na peça que se defendeu (fica enquanto a defesa for o último estado dela) */}
      {NOS.map((n) => {
        const p = ultimoPorNo.get(n.id);
        if (p?.efeito !== 'escudo') return null;
        const atraso = p.de && p.de !== p.no ? 0 : 150; // com pacote, a peça só muda quando ele chega
        return (
          <g key={`escudo-${p.id}`} transform={`translate(${n.x + L / 2 - 6} ${n.y - A / 2 + 4})`}>
            <g className="escudo-surge" style={{ animationDelay: `${atraso}ms` }}>
              <circle r="24" fill="#D9B07A" opacity="0.18" className="no-pulsando" />
              <path d="M0,-17 L14,-11 L14,1 C14,10 7,15 0,19 C-7,15 -14,10 -14,1 L-14,-11 Z" fill="#D9B07A" stroke="#1c1915" strokeWidth="2" />
              <path d="M-6,1 L-1.5,6 L7,-4" fill="none" stroke="#1c1915" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}

      {/* Onda de chegada em cada peça que recebeu algo */}
      {ondas.map((o) => {
        const n = NO[o.no];
        return (
          <rect
            key={`onda-${o.id}`}
            x={n.x - L / 2}
            y={n.y - A / 2}
            width={L}
            height={A}
            fill="none"
            stroke={o.cor}
            strokeWidth="3"
            className="onda-no"
            style={{ animationDelay: `${o.atraso}ms` }}
          />
        );
      })}

      {/* Pacotes em trânsito, com a etiqueta do que levam */}
      {pulsos.map((p) => {
        const a = NO[p.de];
        const b = NO[p.para];
        const largura = p.carga ? Math.min(220, 20 + p.carga.length * 8.6) : 0;
        // Barrado: para na "porta" da peça (antes da borda), treme e some com um ✕.
        const t = p.barrado ? Math.max(0.35, 1 - (L / 2 + 34) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))) : 1;
        const vars = {
          '--x1': `${a.x}px`,
          '--y1': `${a.y}px`,
          '--x2': `${b.x}px`,
          '--y2': `${b.y}px`,
          '--xm': `${a.x + (b.x - a.x) * t}px`,
          '--ym': `${a.y + (b.y - a.y) * t}px`,
        } as React.CSSProperties;
        return (
          <g key={p.id} className={p.barrado ? 'pulso-barrado' : 'pulso-diagrama'} style={vars}>
            <circle r="12" fill={p.cor} filter="url(#brilho)" />
            <circle r="5" fill="#fbfaf7" />
            {p.barrado && (
              <g className="barrado-x">
                <circle r="17" fill="#1c1915" stroke="#E39A80" strokeWidth="2.5" />
                <path d="M-7,-7 L7,7 M7,-7 L-7,7" stroke="#E39A80" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            )}
            {p.carga && (
              <g transform="translate(0 -30)">
                <rect x={-largura / 2} y="-15" width={largura} height="28" rx="14" fill="#1c1915" stroke={p.cor} strokeWidth="1.5" />
                <text textAnchor="middle" y="5" className="text-[15px] font-semibold" fill={p.cor}>
                  {p.carga}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Faíscas no recibo quando as cotas chegam */}
      {festa > 0 && (
        <g key={`festa-${festa}`} transform={`translate(${NO.recibo.x} ${NO.recibo.y})`}>
          {FAISCAS.map((f, i) => (
            <circle key={i} r={f.r} fill={f.cor} className="faisca" style={{ '--dx': `${f.dx}px`, '--dy': `${f.dy}px`, animationDelay: `${f.atraso}ms` } as React.CSSProperties} />
          ))}
        </g>
      )}

      {/* Esteira da rede: um bloco a cada ~2 s; o da compra fica marcado e acumula blocos por cima */}
      <Esteira blocos={blocos} />

      {/* Selo "gravando na blockchain" */}
      {gravando > 0 && (
        <g key={gravando} className="selo-cadeia" transform={`translate(${NO.blockchain.x} ${NO.blockchain.y - A / 2 - 22})`}>
          <rect x="-118" y="-18" width="236" height="32" fill="#8FB8D9" />
          <text textAnchor="middle" y="4" className="text-[16px] font-bold" fill="#1c1915">
            ⛓ GRAVADO NA BLOCKCHAIN
          </text>
        </g>
      )}
      {!compacto && <title>{rotulo}</title>}
    </svg>
  );
}

function SeloDaChave({ acesso }: { acesso: TipoAcesso }) {
  const seguro = acesso === 'passkey';
  const cor = seguro ? '#A9C6A1' : '#D9B07A';
  const texto = seguro ? '🔑 a chave nasce e fica aqui' : acesso === 'email' ? '✉ chave de teste no navegador' : '⚠ chave no navegador (demo)';
  return (
    <g className="selo-chave" transform="translate(120 338)">
      <rect x="-113" y="-14" width="226" height="26" fill="#1c1915" stroke={cor} strokeOpacity="0.7" />
      <text textAnchor="middle" y="5" className="text-[13px] font-semibold" fill={cor}>
        {texto}
      </text>
      {seguro && <rect x="-113" y="-14" width="226" height="26" fill="none" stroke={cor} className="no-pulsando" />}
    </g>
  );
}

function Esteira({ blocos }: { blocos: Bloco[] }) {
  // Os mais novos à direita. O bloco da compra mais recente nunca some: quando passaria do fim,
  // fica preso na primeira posição, com a contagem de blocos gravados depois dele.
  const nossoIdx = blocos.map((b) => !!b.nosso).lastIndexOf(true);
  const nosso = nossoIdx >= 0 ? blocos[nossoIdx] : null;
  const depois = nosso ? blocos.length - 1 - nossoIdx : 0;
  const preso = nosso && depois >= SLOTS;
  const visiveis = blocos.slice(-(preso ? SLOTS - 1 : SLOTS));

  return (
    <g>
      <rect x="0" y={Y_ESTEIRA - 30} width="1000" height={BLOCO_A + 56} fill="url(#esteira-fundo)" />
      <text x="8" y={Y_ESTEIRA - 12} className="text-[13px] uppercase tracking-[0.14em]" fill="#8FB8D9" fillOpacity="0.75">
        a rede · um bloco novo a cada ~2 s
      </text>
      {/* trilho */}
      <line x1="0" y1={Y_ESTEIRA + BLOCO_A / 2} x2="1000" y2={Y_ESTEIRA + BLOCO_A / 2} stroke="#8FB8D9" strokeOpacity="0.25" strokeWidth="2" />
      {visiveis.map((b, i) => {
        const k = visiveis.length - 1 - i;
        return <BlocoDaRede key={b.n} bloco={b} x={xDoSlot(k)} confirmacoes={b === nosso ? depois : 0} />;
      })}
      {preso && nosso && (
        <g>
          <BlocoDaRede key={`preso-${nosso.n}`} bloco={nosso} x={xDoSlot(SLOTS - 1)} confirmacoes={depois} />
          <text x={xDoSlot(SLOTS - 1) + BLOCO_L + 11} y={Y_ESTEIRA + BLOCO_A / 2 + 5} textAnchor="middle" className="text-[15px] font-bold" fill="#8FB8D9">
            ⋯
          </text>
        </g>
      )}
    </g>
  );
}

function BlocoDaRede({ bloco, x, confirmacoes }: { bloco: Bloco; x: number; confirmacoes: number }) {
  const nosso = !!bloco.nosso;
  return (
    <g className="bloco-rede" style={{ transform: `translate(${x}px, ${Y_ESTEIRA}px)` }}>
      <g className={nosso ? 'bloco-nosso' : 'bloco-entra'}>
        <rect width={BLOCO_L} height={BLOCO_A} fill={nosso ? '#8FB8D9' : '#1f2a33'} stroke="#8FB8D9" strokeOpacity={nosso ? 1 : 0.4} strokeWidth="1.5" />
        {nosso ? (
          <>
            <text x={BLOCO_L / 2} y="19" textAnchor="middle" className="text-[13px] font-bold" fill="#1c1915">
              ⛓ sua cota
            </text>
            <text x={BLOCO_L / 2} y="36" textAnchor="middle" className="text-[12px]" fill="#1c1915">
              {confirmacoes > 0 ? `+${confirmacoes} por cima` : 'agora'}
            </text>
            <text x={BLOCO_L / 2} y={BLOCO_A + 18} textAnchor="middle" className="text-[12.5px]" fill="#8FB8D9">
              {recortar(bloco.nosso!, 14)}
            </text>
          </>
        ) : (
          [10, 19, 28, 37].map((y, i) => <rect key={y} x="10" y={y - 2} width={((bloco.n * 7 + i * 13) % 40) + 24} height="3" fill="#8FB8D9" fillOpacity="0.28" />)
        )}
      </g>
    </g>
  );
}

/** Blocos da rede, gerados no navegador (ilustração do ritmo da Base, ~1 bloco a cada 2 s). */
function useEsteira() {
  const [blocos, setBlocos] = useState<Bloco[]>(() => Array.from({ length: SLOTS }, (_, i) => ({ n: i })));
  const contador = useRef(SLOTS);
  useEffect(() => {
    const t = setInterval(() => {
      setBlocos((bs) => [...bs, { n: contador.current++ }].slice(-60));
    }, 2000);
    return () => clearInterval(t);
  }, []);
  const [api] = useState(() => ({
    gravar: (rotulo: string) => setBlocos((bs) => [...bs, { n: contador.current++, nosso: rotulo }].slice(-60)),
    limpar: () => setBlocos((bs) => bs.map((b) => ({ n: b.n }))),
  }));
  return [blocos, api] as const;
}

const FAISCAS = Array.from({ length: 16 }, (_, i) => {
  const ang = (i / 16) * Math.PI * 2;
  const dist = 70 + (i % 3) * 28;
  return { dx: Math.round(Math.cos(ang) * dist * 1.4), dy: Math.round(Math.sin(ang) * dist), r: 3 + (i % 3), cor: i % 2 ? '#A9C6A1' : '#E9D9B8', atraso: (i % 4) * 40 };
});

/** Texto no idioma escolhido (o dicionário é o mesmo do tradutor da página). */
function noIdioma(t: string, idioma: Idioma) {
  return idioma === 'en' ? (traduzir(t)?.trim() ?? t) : t;
}

function recortar(t: string, n: number) {
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
