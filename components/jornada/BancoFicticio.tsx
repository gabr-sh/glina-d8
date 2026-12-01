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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" role="dialog" aria-modal aria-label="Banco Fictício">
      <div className="folha w-full max-w-[460px] rounded-t-[28px] bg-[#f4f2fb] px-5 pb-8 pt-3 text-[#1e1b3a] shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#cfcbe6]" />
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#4b3fb3] text-[15px] font-bold text-white">BF</span>
            <div>
              <div className="text-[15px] font-bold">Banco Fictício</div>
              <div className="text-[12px] text-[#6c6890]">ambiente de demonstração</div>
            </div>
          </div>
          <button onClick={aoFechar} className="rounded-lg px-2 py-1 text-[15px] text-[#4b3fb3]">
            Fechar
          </button>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="text-[14px] text-[#6c6890]">Pagar com Pix</div>
          <div className="mt-1 text-[34px] font-bold tabular-nums">{formatarReais(valorCentavos)}</div>
          <div className="mt-4 space-y-1 text-[15px]">
            <div className="flex justify-between">
              <span className="text-[#6c6890]">Para</span>
              <span className="font-semibold">Glina (demonstração)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6c6890]">Instituição</span>
              <span>PSP Fictício</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#6c6890]">Identificador</span>
              <span className="truncate font-mono text-[12px]">{txid}</span>
            </div>
          </div>
        </div>
        {recusa && (
          <div role="alert" className="mt-4 rounded-2xl bg-[#fde8e8] px-4 py-3 text-[15px] text-[#8a1c1c]">
            {recusa}
          </div>
        )}
        <button
          onClick={pagar}
          disabled={enviando}
          className="mt-5 flex min-h-[60px] w-full items-center justify-center rounded-2xl bg-[#4b3fb3] text-[19px] font-bold text-white disabled:opacity-60"
        >
          {enviando ? 'Enviando Pix…' : 'Pagar agora'}
        </button>
        <p className="mt-3 text-center text-[12px] text-[#6c6890]">Nenhum dinheiro real é movimentado.</p>
      </div>
    </div>
  );
}
