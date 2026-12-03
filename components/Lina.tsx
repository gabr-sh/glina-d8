'use client';

// A Lina é a mascote oficial do Hacklab Glina (kit de 10 poses de uso livre, proporções e cores
// mantidas). As poses usadas ficam em /public/lina/<pose>.webp, convertidas dos PNGs do kit.

export type PoseLina = 'ola' | 'explicando' | 'pensando' | 'comemorando' | 'alerta' | 'prancheta' | 'rosto';

/** Lina de corpo inteiro. `tamanho` é a altura em pixels. */
export function Lina({ pose = 'ola', tamanho = 96, className = '' }: { pose?: PoseLina; tamanho?: number; className?: string }) {
  const largura = pose === 'rosto' ? tamanho : Math.round((tamanho * 2) / 3);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/lina/${pose}.webp`}
      alt=""
      aria-hidden
      width={largura}
      height={tamanho}
      className={`object-contain ${className}`}
      style={{ width: largura, height: tamanho }}
    />
  );
}

/** A Lina num círculo, como avatar no topo das telas. */
export function AvatarLina({ pose = 'rosto', className = '' }: { pose?: PoseLina; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/lina/${pose}.webp`} alt="" aria-hidden width={52} height={52} className={`l-avatar ${className}`} />
  );
}

/** Fala da Lina: avatar e texto, separados por um fio, no padrão Linha. */
export function FalaDaLina({ pose = 'explicando', children }: { pose?: PoseLina; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <AvatarLina pose={pose} />
      <div className="flex-1 border-l-[1.5px] border-tinta py-1 pl-3 text-[17px] leading-snug text-tinta">{children}</div>
    </div>
  );
}
