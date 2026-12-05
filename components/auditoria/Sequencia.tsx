'use client';

// Vista "Sequência" do raio-x: as mesmas informações do diagrama, em ordem de tempo.
// Uma raia por peça; cada passo vira uma seta de quem mandou para quem recebeu (ou um ponto, quando
// acontece dentro da peça), com o tempo desde o primeiro passo na margem. O que vai para a rede ganha
// uma faixa azul. Cada mensagem se desenha da origem ao destino quando aparece.

import { useEffect, useRef } from 'react';
import { COR, type NoId, type Passo } from './arquitetura';

const RAIAS: { id: NoId; titulo: string }[] = [
  { id: 'celular', titulo: 'Celular' },
  { id: 'servidor', titulo: 'Servidor' },
  { id: 'banco', titulo: 'Banco' },
  { id: 'webhook', titulo: 'Webhook' },
  { id: 'patrocinio', titulo: 'Taxa' },
  { id: 'blockchain', titulo: 'Rede' },
  { id: 'recibo', titulo: 'Recibo' },
  { id: 'custodia', titulo: 'Custódia' },
];
const MARGEM = 86;
const LARGURA_RAIA = (1000 - MARGEM) / RAIAS.length;
const ALTURA_LINHA = 50;
const xDa = (no: NoId) => MARGEM + LARGURA_RAIA * (RAIAS.findIndex((r) => r.id === no) + 0.5);

export function Sequencia({ passos, alturaMax }: { passos: Passo[]; alturaMax?: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const primeiraVez = useRef(true);

  useEffect(() => {
    const c = caixa.current;
    if (c) c.scrollTo({ top: c.scrollHeight, behavior: primeiraVez.current ? 'auto' : 'smooth' });
    primeiraVez.current = false;
  }, [passos.length]);
  // As animações são CSS de entrada: cada linha (chave estável) se desenha uma vez, quando aparece.

  const t0 = passos.find((p) => p.em)?.em;
  const altura = 16 + Math.max(passos.length, 1) * ALTURA_LINHA;

  return (
    <div className="flex flex-col" style={alturaMax ? { maxHeight: alturaMax } : undefined}>
      {/* Cabeçalho das raias (fica parado enquanto as mensagens rolam) */}
      <svg viewBox="0 0 1000 40" className="block h-auto w-full shrink-0" aria-hidden>
        <text x="8" y="26" className="fill-cacau-500 text-[13px] uppercase tracking-[0.12em]">
          tempo
        </text>
        {RAIAS.map((r) => (
          <g key={r.id} transform={`translate(${xDa(r.id)} 0)`}>
            <rect x={-LARGURA_RAIA / 2 + 4} y="4" width={LARGURA_RAIA - 8} height="30" fill={r.id === 'blockchain' ? '#1f2a33' : '#2c2924'} stroke={r.id === 'blockchain' ? '#8FB8D9' : '#F4F2ED'} strokeOpacity="0.3" />
            <text textAnchor="middle" y="25" className="text-[15px] font-semibold" fill={r.id === 'blockchain' ? '#8FB8D9' : '#F4F2ED'}>
              {r.titulo}
            </text>
          </g>
        ))}
      </svg>

      <div ref={caixa} className="rolagem-creme min-h-[200px] flex-1 overflow-y-auto" data-testid="sequencia">
        <svg viewBox={`0 0 1000 ${altura}`} className="block h-auto w-full" role="img" aria-label="Linha do tempo da arquitetura, mensagem por mensagem">
          <defs>
            {Object.entries(COR).map(([tom, cor]) => (
              <marker key={tom} id={`seta-${tom}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={cor} />
              </marker>
            ))}
          </defs>

          {/* Raias */}
          {RAIAS.map((r) => (
            <g key={r.id}>
              {r.id === 'blockchain' && <rect x={xDa(r.id) - LARGURA_RAIA / 2 + 4} y="0" width={LARGURA_RAIA - 8} height={altura} fill="#8FB8D9" fillOpacity="0.05" />}
              <line x1={xDa(r.id)} y1="0" x2={xDa(r.id)} y2={altura} stroke="#F4F2ED" strokeOpacity="0.12" strokeDasharray="3 6" />
            </g>
          ))}

          {passos.length === 0 && (
            <text x="500" y="40" textAnchor="middle" className="fill-cacau-500 text-[16px]">
              Nada ainda. Comece a jornada no celular e as mensagens aparecem aqui, em ordem.
            </text>
          )}

          {passos.map((p, i) => {
            const y = 34 + i * ALTURA_LINHA;
            const cor = COR[p.tom];
            const xNo = xDa(p.no);
            const temSeta = p.de && p.de !== p.no;
            const xDe = temSeta ? xDa(p.de!) : xNo;
            const meio = (xDe + xNo) / 2;
            // O título fica sobre a seta; num ponto isolado, ao lado (para dentro do quadro).
            const ancora = temSeta ? 'middle' : xNo > 640 ? 'end' : 'start';
            const xTitulo = temSeta ? meio : xNo + (ancora === 'end' ? -14 : 14);
            const dt = p.em && t0 ? (p.em - t0) / 1000 : null;
            return (
              <g key={p.id} className="seq-linha">
                {p.tom === 'cadeia' && <rect x={MARGEM} y={y - 30} width={1000 - MARGEM} height={ALTURA_LINHA - 6} fill="#8FB8D9" fillOpacity="0.12" />}
                {p.tom === 'erro' && <rect x={MARGEM} y={y - 30} width={1000 - MARGEM} height={ALTURA_LINHA - 6} fill="#E39A80" fillOpacity="0.08" />}
                <text x="8" y={y + 5} className="font-mono text-[13px]" fill="#8f8578">
                  {dt == null ? '·' : `+${dt.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`}
                </text>
                {temSeta ? (
                  <path
                    d={`M ${xDe} ${y} L ${xNo + (xNo > xDe ? -6 : 6)} ${y}`}
                    pathLength={1}
                    stroke={cor}
                    strokeWidth="2.5"
                    fill="none"
                    markerEnd={`url(#seta-${p.tom})`}
                    className="seq-traco"
                  />
                ) : null}
                {temSeta && <circle cx={xDe} cy={y} r="4" fill={cor} />}
                {!temSeta && <circle cx={xNo} cy={y} r="7" fill={cor} />}
                <text
                  x={xTitulo}
                  y={temSeta ? y - 9 : y + 5}
                  textAnchor={ancora}
                  className="text-[15px] font-semibold"
                  fill={cor}
                  stroke="#2c2924"
                  strokeWidth="5"
                  paintOrder="stroke"
                >
                  {p.tom === 'cadeia' ? '⛓ ' : p.tom === 'erro' ? '✗ ' : p.tom === 'alerta' ? '! ' : ''}
                  {p.titulo}
                  {p.carga && temSeta ? ` · ${p.carga}` : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
