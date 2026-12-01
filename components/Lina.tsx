'use client';

// A Lina é a mascote oficial do Hacklab Glina (kit de 10 poses de uso livre).
// Coloque os PNGs oficiais em /public/lina/<pose>.png; enquanto não estiverem lá,
// mostramos uma ilustração simples no mesmo espírito.

import { useEffect, useState } from 'react';

export type PoseLina = 'ola' | 'explicando' | 'pensando' | 'comemorando' | 'alerta' | 'prancheta';

export function Lina({ pose = 'ola', tamanho = 96, className = '' }: { pose?: PoseLina; tamanho?: number; className?: string }) {
  // Começa com a ilustração e só troca pelo PNG oficial se ele carregar (sem ícone quebrado).
  const [temImagem, setTemImagem] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setTemImagem(true);
    img.src = `/lina/${pose}.png`;
  }, [pose]);
  if (temImagem) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/lina/${pose}.png`}
        alt=""
        aria-hidden
        width={tamanho}
        height={tamanho}
        className={`object-contain ${className}`}
        style={{ width: tamanho, height: tamanho }}
      />
    );
  }
  return <LinaDesenho pose={pose} tamanho={tamanho} className={className} />;
}

function LinaDesenho({ pose, tamanho, className }: { pose: PoseLina; tamanho: number; className: string }) {
  const boca =
    pose === 'alerta' ? 'M44 66 Q50 62 56 66' : pose === 'pensando' ? 'M45 66 L55 65' : 'M43 63 Q50 70 57 63';
  return (
    <svg viewBox="0 0 100 100" width={tamanho} height={tamanho} className={className} aria-hidden>
      <circle cx="50" cy="50" r="48" fill="#f2c9a5" opacity="0.35" />
      {/* cabelo e coque */}
      <circle cx="74" cy="22" r="11" fill="#7a3f22" />
      <path d="M22 52 Q20 18 50 16 Q80 18 78 52 Q74 36 50 34 Q28 36 22 52Z" fill="#8a4a2a" />
      {/* rosto */}
      <ellipse cx="50" cy="55" rx="24" ry="26" fill="#f6d2b4" />
      <path d="M26 50 Q30 30 50 30 Q70 30 74 50 Q66 40 50 40 Q34 40 26 50Z" fill="#8a4a2a" />
      {/* óculos */}
      <circle cx="41" cy="54" r="7" fill="none" stroke="#2b2420" strokeWidth="2" />
      <circle cx="59" cy="54" r="7" fill="none" stroke="#2b2420" strokeWidth="2" />
      <path d="M48 54 L52 54" stroke="#2b2420" strokeWidth="2" />
      <circle cx="41" cy="54" r="2" fill="#2b2420" />
      <circle cx="59" cy="54" r="2" fill="#2b2420" />
      <path d={boca} stroke="#9c5f35" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {pose === 'comemorando' && <path d="M14 30 l4 -6 M86 30 l-4 -6 M10 44 l6 -2 M90 44 l-6 -2" stroke="#d99a6c" strokeWidth="3" strokeLinecap="round" />}
      {pose === 'alerta' && <text x="80" y="30" fontSize="20" fontWeight="800" fill="#a4541f">!</text>}
      {pose === 'pensando' && <text x="78" y="32" fontSize="16" fontWeight="800" fill="#7a6656">?</text>}
    </svg>
  );
}

/** Balão de fala da Lina. */
export function FalaDaLina({ pose = 'explicando', children }: { pose?: PoseLina; children: React.ReactNode }) {
  return (
    <div className="flex items-end gap-3">
      <Lina pose={pose} tamanho={72} className="shrink-0" />
      <div className="relative rounded-2xl rounded-bl-sm bg-creme-50 px-4 py-3 text-[17px] leading-snug shadow-sm ring-1 ring-creme-300">
        {children}
      </div>
    </div>
  );
}
