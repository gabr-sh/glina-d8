'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function Qr({ texto, tamanho = 200, escuro = '#2b2420', claro = '#fffbf5', rotulo }: { texto: string; tamanho?: number; escuro?: string; claro?: string; rotulo: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    QRCode.toString(texto, { type: 'svg', margin: 1, color: { dark: escuro, light: claro }, errorCorrectionLevel: 'M' })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [texto, escuro, claro]);
  return (
    <div
      role="img"
      aria-label={rotulo}
      style={{ width: tamanho, height: tamanho }}
      className="overflow-hidden rounded-xl [&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
