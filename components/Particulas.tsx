'use client';

// Animação inspirada na faixa "Statement" do site da Glina: pontos soltos que convergem e formam
// uma estrutura ordenada. Aqui eles formam as nossas hachuras (cada linha, uma cota).
// Implementação própria em canvas 2D, sem biblioteca. Respeita "reduzir movimento" do sistema.

import { useEffect, useRef, useState } from 'react';
import { Hachuras } from '@/components/linha';

type Props = {
  alturas: number[];
  altura: number;
  cores?: string[];
  cor?: string;
  espessura?: number;
  alinhar?: 'start' | 'end';
  duracaoMs?: number;
  /** Atraso antes de começar, para combinar com a entrada da tela. */
  atrasoMs?: number;
};

type Ponto = { x0: number; y0: number; x1: number; y1: number; cor: string; atraso: number };

const suavizar = (t: number) => 1 - Math.pow(1 - t, 3);

export function HachurasDePontos({ alturas, altura, cores, cor = '#8A6E4C', espessura = 1.5, alinhar = 'end', duracaoMs = 4500, atrasoMs = 150 }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [pronto, setPronto] = useState(false);
  // Os arrays mudam de identidade a cada renderização; a animação só deve recomeçar se o desenho mudar.
  const desenho = JSON.stringify({ alturas, cores: cores ?? null });

  useEffect(() => {
    const { alturas: hs, cores: cs } = JSON.parse(desenho) as { alturas: number[]; cores: string[] | null };
    const div = caixa.current;
    const canvas = tela.current;
    if (!div || !canvas) return;
    let quadro = 0;
    let vivo = true;
    const concluir = () => {
      if (vivo) setPronto(true);
    };
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ctx = canvas.getContext('2d');
    if (reduzir || !ctx) {
      quadro = requestAnimationFrame(concluir);
      return () => {
        vivo = false;
        cancelAnimationFrame(quadro);
      };
    }

    const largura = div.clientWidth;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(largura * dpr);
    canvas.height = Math.round(altura * dpr);
    canvas.style.width = `${largura}px`;
    canvas.style.height = `${altura}px`;
    ctx.scale(dpr, dpr);

    // Mesma distribuição do flex "justify-between" das hachuras.
    const n = hs.length;
    const passo = n > 1 ? (largura - espessura) / (n - 1) : 0;
    const pontos: Ponto[] = [];
    hs.forEach((h, i) => {
      const x = i * passo + espessura / 2;
      const quantos = Math.max(2, Math.round(h / 5));
      for (let k = 0; k < quantos; k++) {
        const yLinha = alinhar === 'start' ? (k / (quantos - 1)) * h : altura - (k / (quantos - 1)) * h;
        pontos.push({
          x0: Math.random() * largura * 1.2 - largura * 0.1,
          y0: Math.random() * altura * 1.6 - altura * 0.3,
          x1: x,
          y1: yLinha,
          cor: cs?.[i] ?? cor,
          atraso: Math.random() * 0.35,
        });
      }
    });

    const inicio = performance.now() + atrasoMs;
    const desenhar = (agora: number) => {
      if (!vivo) return;
      const t = Math.max(0, (agora - inicio) / duracaoMs);
      ctx.clearRect(0, 0, largura, altura);
      for (const p of pontos) {
        const local = Math.min(1, Math.max(0, (t - p.atraso) / (1 - p.atraso)));
        const e = suavizar(local);
        ctx.globalAlpha = 0.35 + 0.65 * e;
        ctx.fillStyle = p.cor;
        ctx.fillRect(p.x0 + (p.x1 - p.x0) * e - 0.8, p.y0 + (p.y1 - p.y0) * e - 0.8, 1.6, 1.6);
      }
      if (t < 1) quadro = requestAnimationFrame(desenhar);
      else concluir();
    };
    quadro = requestAnimationFrame(desenhar);
    return () => {
      vivo = false;
      cancelAnimationFrame(quadro);
    };
  }, [desenho, altura, cor, espessura, alinhar, duracaoMs, atrasoMs]);

  return (
    <div ref={caixa} className="relative w-full overflow-hidden" style={{ height: altura }}>
      <canvas ref={tela} aria-hidden className="pointer-events-none absolute inset-0" style={{ opacity: pronto ? 0 : 1, transition: 'opacity 0.5s' }} />
      <div style={{ opacity: pronto ? 1 : 0, transition: 'opacity 0.6s' }}>
        <Hachuras alturas={alturas} cores={cores} cor={cor} espessura={espessura} alinhar={alinhar} altura={altura} />
      </div>
    </div>
  );
}
