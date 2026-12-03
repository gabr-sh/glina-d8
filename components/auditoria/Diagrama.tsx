'use client';

// Raio-x da arquitetura. Recebe a lista de passos (ao vivo ou roteirizada) e:
// - acende cada peça com a cor do último passo que passou por ela;
// - manda um pulso pela ligação quando um passo novo chega de outra peça;
// - dá destaque próprio ao momento em que algo é gravado na blockchain;
// - transforma o recibo em link para o explorador público quando há transação.

import { useEffect, useRef, useState } from 'react';
import { ARESTAS, COR, NO, NOS, type NoId, type Passo } from './arquitetura';

const L = 214; // largura do nó
const A = 98; // altura do nó

type Pulso = { id: string; de: NoId; para: NoId; cor: string };

export function Diagrama({ passos, compacto = false, rotulo = 'Diagrama da arquitetura', alturaMax }: { passos: Passo[]; compacto?: boolean; rotulo?: string; alturaMax?: number }) {
  const vistos = useRef<Set<string>>(new Set());
  const [pulsos, setPulsos] = useState<Pulso[]>([]);
  const [gravando, setGravando] = useState(0);

  // Detecta passos novos para animar (os antigos só pintam o estado).
  useEffect(() => {
    const novos = passos.filter((p) => !vistos.current.has(p.id));
    // Primeira carga com muitos passos (histórico): não dispara uma chuva de pulsos.
    const primeiraCarga = vistos.current.size === 0 && novos.length > 3;
    for (const p of novos) vistos.current.add(p.id);
    if (primeiraCarga) return;
    const comLigacao = novos.filter((p) => p.de && p.de !== p.no).slice(-4);
    if (comLigacao.length) {
      const ps = comLigacao.map((p) => ({ id: p.id, de: p.de!, para: p.no, cor: COR[p.tom] }));
       
      setPulsos((atual) => [...atual, ...ps].slice(-8));
      const t = setTimeout(() => setPulsos((atual) => atual.filter((x) => !ps.some((n) => n.id === x.id))), 1300);
      if (novos.some((p) => p.tom === 'cadeia')) setGravando((g) => g + 1);
      return () => clearTimeout(t);
    }
    if (novos.some((p) => p.tom === 'cadeia')) setGravando((g) => g + 1);
  }, [passos]);

  // Quando a lista é zerada (simulação reiniciada), esquece o que já viu.
  useEffect(() => {
    if (passos.length === 0) {
      vistos.current = new Set();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinício explícito
      setPulsos([]);
    }
  }, [passos.length]);

  const ultimoPorNo = new Map<NoId, Passo>();
  for (const p of passos) ultimoPorNo.set(p.no, p);
  const ultimo = passos[passos.length - 1];
  const ligacoesUsadas = new Set(passos.filter((p) => p.de).map((p) => `${p.de}>${p.no}`));
  const linkCadeia = [...passos].reverse().find((p) => p.link)?.link;

  return (
    <svg viewBox="0 0 1000 540" className="mx-auto block h-auto w-full select-none" style={alturaMax ? { maxHeight: alturaMax } : undefined} role="img" aria-label={rotulo}>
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
      </defs>

      {/* Zonas: o que fica no aparelho, o que a Glina opera e o que é público */}
      <rect x="4" y="180" width="232" height="170" fill="none" stroke="#F4F2ED" strokeOpacity="0.14" strokeDasharray="4 6" />
      <text x="12" y="200" className="fill-cacau-500 text-[14px] uppercase tracking-[0.14em]">no aparelho</text>
      <rect x="758" y="186" width="236" height="168" fill="url(#tracos)" stroke="#8FB8D9" strokeOpacity="0.35" strokeDasharray="4 6" />
      <text x="766" y="346" className="text-[14px] uppercase tracking-[0.14em]" fill="#8FB8D9" fillOpacity="0.8">
        registro público
      </text>
      {!compacto && (
        <text x="500" y="534" textAnchor="middle" className="fill-cacau-500 text-[15px]">
          O usuário só vê o celular. Todo o resto acontece sem termo técnico na tela.
        </text>
      )}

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
            strokeOpacity={usada ? 0.55 : 0.12}
            strokeWidth={usada ? 2 : 1.5}
            strokeDasharray={usada ? undefined : '3 6'}
          />
        );
      })}

      {/* Pulsos em trânsito */}
      {pulsos.map((p) => {
        const a = NO[p.de];
        const b = NO[p.para];
        return (
          <g key={p.id} className="pulso-diagrama" style={{ '--x1': `${a.x}px`, '--y1': `${a.y}px`, '--x2': `${b.x}px`, '--y2': `${b.y}px` } as React.CSSProperties}>
            <circle r="11" fill={p.cor} filter="url(#brilho)" />
            <circle r="5" fill="#fbfaf7" />
          </g>
        );
      })}

      {/* Nós */}
      {NOS.map((n) => {
        const p = ultimoPorNo.get(n.id);
        const cor = p ? COR[p.tom] : undefined;
        const eAgora = ultimo?.no === n.id;
        const cadeia = n.id === 'blockchain';
        const conteudo = (
          <g key={n.id} transform={`translate(${n.x - L / 2} ${n.y - A / 2})`} className={eAgora ? 'no-agora' : undefined}>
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
              {n.sub}
            </text>
            <text x="18" y="82" fill={cor ?? '#8f8578'} className="text-[15px]">
              {p ? recortar(p.titulo, 24) : 'aguardando'}
            </text>
          </g>
        );
        if (n.id === 'recibo' && linkCadeia)
          return (
            <a key={n.id} href={linkCadeia} target="_blank" rel="noreferrer" aria-label="Abrir a transação no explorador público">
              {conteudo}
              <text x={n.x} y={n.y + A / 2 + 22} textAnchor="middle" className="text-[15px] underline" fill="#8FB8D9">
                conferir no explorador ↗
              </text>
            </a>
          );
        return conteudo;
      })}

      {/* Selo "gravando na blockchain" */}
      {gravando > 0 && (
        <g key={gravando} className="selo-cadeia" transform={`translate(${NO.blockchain.x} ${NO.blockchain.y - A / 2 - 22})`}>
          <rect x="-118" y="-18" width="236" height="32" fill="#8FB8D9" />
          <text textAnchor="middle" y="4" className="text-[16px] font-bold" fill="#1c1915">
            ⛓ GRAVADO NA BLOCKCHAIN
          </text>
        </g>
      )}
    </svg>
  );
}

function recortar(t: string, n: number) {
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
