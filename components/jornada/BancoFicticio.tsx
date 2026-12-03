'use client';

// Simula o "outro app": o banco da pessoa. Visual propositalmente diferente do app da Glina.

import { useState } from 'react';
import { formatarReais } from '@/lib/dinheiro';

export function BancoFicticio({
  txid,
  valorCentavos,
  aoFechar,
  aoPagar,
}: {
  txid: string;
  valorCentavos: number;
  aoFechar: () => void;
  aoPagar: () => Promise<{ pago: boolean; mensagem: string }>;
}) {
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);

  async function pagar() {
    setEnviando(true);
    setRecusa(null);
    try {
      const r = await aoPagar();
      if (!r.pago) setRecusa(r.mensagem);
    } catch {
      setRecusa('Não foi possível completar o Pix agora.');
    } finally {
      setEnviando(false);
    }
  }

  // Visual de folha nativa do iPhone (fonte do sistema, lista agrupada, azul do sistema), para a pessoa
  // sentir que saiu do app da Glina e está pagando no próprio celular. Sem marca de banco real.
  const sistema = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif' };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" role="dialog" aria-modal aria-label="Banco de teste" style={sistema}>
      <div className="folha w-full max-w-[460px] rounded-t-[14px] bg-[#F2F2F7] px-4 pb-8 pt-2 text-black shadow-2xl">
        <div className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-[#C7C7CC]" aria-hidden />
        <div className="relative mb-4 flex h-11 items-center justify-center">
          <button onClick={aoFechar} className="absolute left-0 px-1 py-2 text-[17px] text-[#007AFF]">
            Cancelar
          </button>
          <span className="text-[17px] font-semibold">Pix</span>
        </div>
        <div className="mb-1 px-4 text-[13px] uppercase tracking-[0.02em] text-[#6D6D72]">Banco de teste · simula o app do seu banco</div>
        <div className="rounded-[10px] bg-white px-4 py-4 text-center">
          <div className="text-[13px] text-[#6D6D72]">Valor</div>
          <div className="mt-0.5 text-[34px] font-bold tracking-tight tabular-nums">{formatarReais(valorCentavos)}</div>
        </div>
        <div className="mt-6 overflow-hidden rounded-[10px] bg-white text-[17px]">
          <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
            <span>Para</span>
            <span className="text-[#6D6D72]">Glina (demonstração)</span>
          </div>
          <div className="ml-4 h-px bg-[#C6C6C8]" />
          <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
            <span>Instituição</span>
            <span className="text-[#6D6D72]">PSP Fictício</span>
          </div>
          <div className="ml-4 h-px bg-[#C6C6C8]" />
          <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
            <span className="shrink-0">Identificador</span>
            <span className="truncate font-mono text-[13px] text-[#6D6D72]">{txid}</span>
          </div>
        </div>
        {recusa && (
          <div role="alert" className="mt-4 rounded-[10px] bg-white px-4 py-3 text-[15px] text-[#FF3B30]">
            {recusa}
          </div>
        )}
        <button
          onClick={pagar}
          disabled={enviando}
          className="mt-6 flex min-h-[50px] w-full items-center justify-center rounded-[12px] bg-[#007AFF] text-[17px] font-semibold text-white disabled:opacity-60"
        >
          {enviando ? 'Enviando Pix…' : 'Pagar agora'}
        </button>
        <p className="mt-3 text-center text-[13px] text-[#6D6D72]">Banco de teste · nenhum dinheiro real é movimentado.</p>
      </div>
    </div>
  );
}
