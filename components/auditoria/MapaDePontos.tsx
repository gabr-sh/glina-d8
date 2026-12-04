'use client';

// Mapa-múndi de pontos, fundo da primeira dobra do palco. "Fundo global" sem uma palavra: a mesma
// ideia da abertura do app (pontos soltos que se organizam), agora formando os continentes.
//
// Os continentes vêm do world-atlas (Natural Earth 1:110m, domínio público), já reduzidos aqui a
// uma grade de 240 x 89 (projeção equirretangular, latitudes de 78° N a 56° S, sem a Antártida).
// Cada linha da grade guarda "início comprimento" das corridas de terra, separadas por espaço; as
// linhas da grade são separadas por ";". Embutido no código para a página não depender de rede
// externa durante a avaliação.

import { useEffect, useRef } from 'react';

const COLUNAS = 240;
const LINHAS = 89;
const TERRA = [
  '40 2 55 1 61 6 73 34 130 1 188 2;42 4 47 2 52 3 58 2 63 3 80 27 159 4 180 16 211 5',
  '37 5 57 1 82 24 156 3 178 15;36 11 48 2 52 3 56 2 60 6 83 22 155 2 166 2 174 32 213 3',
  '0 2 15 2 38 1 42 8 56 2 61 11 85 20 138 1 156 2 165 3 169 38 208 13 239 1',
  '11 16 32 5 38 1 42 11 54 5 63 2 69 6 84 1 86 18 132 10 160 2 165 3 169 58 228 2 233 5',
  '0 2 9 35 48 2 54 2 57 4 62 3 69 1 71 5 84 16 130 16 149 2 154 15 170 70',
  '0 3 4 2 12 53 71 8 84 13 129 13 143 4 150 18 169 71;3 2 9 53 63 1 68 7 85 8 105 6 127 7 137 6 147 93',
  '5 1 12 48 63 1 65 1 72 5 86 7 107 1 126 7 135 104;9 49 66 1 68 3 75 1 87 5 123 9 134 103',
  '10 11 22 35 68 6 89 2 123 9 134 90 228 6;12 6 27 30 68 6 76 2 124 2 127 5 135 80 221 2 226 3',
  '15 1 17 2 31 27 69 10 116 3 128 3 136 77 224 5;13 1 32 30 69 10 116 2 125 2 128 2 134 77 224 4',
  '10 1 33 32 67 15 114 2 118 1 126 1 131 1 133 78 224 3;34 31 67 16 114 2 117 3 123 92 224 2',
  '35 31 67 15 117 4 122 93 224 1;35 1 37 39 81 2 116 1 121 93 215 1;37 37 75 2 80 5 117 96',
  '37 40 84 1 118 27 146 66 215 1;37 43 119 9 129 11 142 1 145 66;37 37 76 1 119 6 126 2 130 9 146 64 214 3',
  '37 36 114 8 127 3 132 6 148 59 213 1 215 1;37 35 114 7 129 2 133 12 146 60 213 1',
  '37 33 114 6 130 1 133 2 137 62 201 1 203 2 213 2;38 32 114 6 128 3 134 2 138 61 203 3 213 1',
  '39 30 116 1 121 6 139 1 141 2 144 57 204 2 211 3;39 30 116 11 136 1 141 2 144 55 204 2 208 5',
  '41 26 115 12 143 57 207 4;42 24 114 16 133 3 143 58 207 1;45 21 113 19 133 68;45 11 65 1 113 39 154 47',
  '43 2 46 9 65 1 111 31 144 9 155 45;45 1 47 8 65 2 68 1 110 33 144 9 157 43',
  '48 7 110 33 145 9 156 2 165 34 200 1;49 6 64 2 109 35 146 13 166 31 200 1',
  '14 1 50 5 61 1 67 2 109 36 146 13 167 11 181 11 193 1;16 1 50 6 60 2 68 2 109 36 147 11 168 9 182 9 193 1',
  '51 6 58 3 68 1 70 4 75 1 109 36 148 10 169 7 183 8 200 1;53 8 109 37 148 8 169 6 183 8 200 2',
  '58 6 109 38 148 6 169 4 185 7 200 1;59 5 109 39 149 3 170 3 185 8 200 2;62 2 109 40 170 3 186 1 188 5',
  '63 1 70 4 110 39 151 3 171 2 189 3 199 1 201 2;64 1 67 1 69 10 111 43 171 3 190 1',
  '68 13 111 42 173 1 186 1 201 3;68 14 113 40 173 1 187 1 197 1 203 1;68 17 114 2 118 1 124 28 184 1 187 2 196 3',
  '68 18 126 25 185 1 187 2 195 3;68 18 126 24 186 3 194 5;67 19 126 23 186 3 193 5 200 1 202 1 205 1',
  '66 23 126 22 187 3 193 5 201 1 207 2;67 25 126 21 187 3 193 5 199 2 208 2 211 3 220 1',
  '66 29 127 19 188 3 201 1 210 7;66 30 128 18 212 6 219 2;67 30 128 18 191 4 212 6',
  '67 30 129 17 196 1 198 1 200 2 203 2 214 2 218 1;68 28 129 18 202 1 219 1;68 27 129 18 208 1',
  '69 25 128 19 152 1 207 4 214 2;69 25 128 19 152 1 203 2 206 4 214 3;71 23 128 19 150 3 202 10 214 3 231 1',
  '72 22 128 17 149 4 201 16 238 1;73 20 128 16 149 4 201 17;73 20 129 14 149 3 198 21;73 19 129 15 149 3 196 24',
  '73 17 130 14 149 3 196 25;73 15 130 12 150 1 196 26;73 15 130 12 196 26;72 15 131 11 196 26',
  '72 15 131 10 197 25;72 14 132 8 197 25;72 13 132 7 197 6 209 12;72 12 132 2 197 3 210 1 212 9;71 11 213 7',
  '71 11 213 7 236 1;71 9 217 1 236 3;71 7 237 1;71 6 217 2 234 2;71 6 217 1 233 2;70 6 232 2;70 5 232 1;70 6',
  '70 5 166 1;70 4;70 4;71 4;74 1',
].join(';');

type Alvo = { col: number; lin: number; claro: boolean };

/**
 * Decodifica a grade uma vez só (módulo): um ponto por célula de terra. (Testamos intercalar um
 * ponto a mais entre quatro células para adensar; ficou carregado e voltamos a um por célula.)
 */
const ALVOS: Alvo[] = TERRA.split(';').flatMap((linha, lin) => {
  const v = linha ? linha.split(' ').map(Number) : [];
  const out: Alvo[] = [];
  for (let i = 0; i < v.length; i += 2) {
    for (let col = v[i]; col < v[i] + v[i + 1]; col++) out.push({ col, lin, claro: (col + lin) % 7 === 0 });
  }
  return out;
});

const suavizar = (t: number) => 1 - Math.pow(1 - t, 3);
/** Normal padrão (Box-Muller): nuvem densa perto do destino e rala na borda, sem cara de retângulo. */
const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/**
 * Ocupa o elemento pai inteiro (posicione o pai). O mapa cobre a largura e fica centralizado; se a
 * área for mais baixa que o mapa, ele encolhe para caber na altura. Em telas estreitas, pula
 * colunas e linhas para os pontos não ficarem a menos de ~5 px uns dos outros.
 */
export function MapaDePontos({
  alfa = 0.4,
  duracaoMs = 4200,
  centralizar = false,
  espacoMinimo = 5,
}: {
  alfa?: number;
  duracaoMs?: number;
  /** Centraliza na vertical (na abertura do app); por padrão encosta no topo (palco). */
  centralizar?: boolean;
  /** Distância mínima entre pontos, em px: abaixo disso, pula células para não embolar. */
  espacoMinimo?: number;
}) {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let quadro = 0;
    let vivo = true;

    const layout = () => {
      const caixa = canvas.parentElement!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(caixa.width * dpr);
      canvas.height = Math.round(caixa.height * dpr);
      canvas.style.width = `${caixa.width}px`;
      canvas.style.height = `${caixa.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let w = caixa.width;
      let h = (w * LINHAS) / COLUNAS;
      if (h > caixa.height) {
        h = caixa.height;
        w = (h * COLUNAS) / LINHAS;
      }
      // Encostado no topo (logo abaixo da navegação), e não centralizado: centralizar deixava uma
      // faixa vazia entre o cabeçalho e o Ártico. A sobra, quando há, fica embaixo, onde mora o
      // convite para rolar.
      const passo = w / COLUNAS;
      const salto = Math.max(1, Math.ceil(espacoMinimo / passo));
      return {
        larg: caixa.width,
        alt: caixa.height,
        x0: (caixa.width - w) / 2,
        y0: centralizar ? (caixa.height - h) / 2 : 0,
        passo,
        salto,
        raio: Math.min(1.6, Math.max(1, passo * salto * 0.17)),
        w,
        h,
      };
    };

    const pontosPara = (L: ReturnType<typeof layout>) =>
      // Tela estreita (salto > 1): pula células, para os pontos não embolarem.
      ALVOS.filter((a) => a.col % L.salto === 0 && a.lin % L.salto === 0).map((a) => {
        const x1 = L.x0 + (a.col + 0.5) * L.passo;
        const y1 = L.y0 + (a.lin + 0.5) * L.passo;
        return {
          x1,
          y1,
          x0: Math.min(L.larg, Math.max(0, x1 + normal() * L.w * 0.06)),
          y0: Math.min(L.alt, Math.max(0, y1 + normal() * L.h * 0.25)),
          cor: a.claro ? '#C9A48A' : '#8A6E4C',
          atraso: Math.random() * 0.35,
        };
      });

    let L = layout();
    let pontos = pontosPara(L);

    const desenhar = (e: (p: (typeof pontos)[number]) => number, entrada: (p: (typeof pontos)[number]) => number) => {
      ctx.clearRect(0, 0, L.larg, L.alt);
      for (const p of pontos) {
        const k = e(p);
        ctx.globalAlpha = alfa * (0.4 + 0.6 * k) * entrada(p);
        ctx.fillStyle = p.cor;
        ctx.beginPath();
        ctx.arc(p.x0 + (p.x1 - p.x0) * k, p.y0 + (p.y1 - p.y0) * k, L.raio, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const final = () => desenhar(() => 1, () => 1);

    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduzir) final();
    else {
      const inicio = performance.now() + 200;
      const passoAnim = (agora: number) => {
        if (!vivo) return;
        const t = Math.max(0, (agora - inicio) / duracaoMs);
        desenhar(
          (p) => suavizar(Math.min(1, Math.max(0, (t - p.atraso) / (1 - p.atraso)))),
          // Cada ponto surge do nada nos primeiros instantes: a nuvem aparece, não "liga".
          (p) => Math.max(0, Math.min(1, (agora - inicio) / 500 / (0.4 + p.atraso))),
        );
        if (t < 1) quadro = requestAnimationFrame(passoAnim);
      };
      quadro = requestAnimationFrame(passoAnim);
    }

    // Redimensionou: refaz o layout e desenha já pronto (a formação só acontece na chegada).
    let espera: ReturnType<typeof setTimeout> | undefined;
    const aoRedimensionar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        cancelAnimationFrame(quadro);
        L = layout();
        pontos = pontosPara(L);
        final();
      }, 150);
    };
    window.addEventListener('resize', aoRedimensionar);
    return () => {
      vivo = false;
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
      window.removeEventListener('resize', aoRedimensionar);
    };
  }, [alfa, duracaoMs, centralizar, espacoMinimo]);

  return <canvas ref={tela} aria-hidden className="pointer-events-none absolute inset-0" />;
}
