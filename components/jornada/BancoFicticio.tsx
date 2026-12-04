'use client';

// Simula o "outro app": o banco da pessoa. Visual propositalmente diferente do app da Glina.
//
// O fluxo imita o Pix por biometria (Jornada Sem Redirecionamento do Open Finance, obrigatória nos
// bancos do Pix desde janeiro de 2026): na primeira compra, a pessoa autoriza uma vez a Glina a
// iniciar Pix na conta dela ("Conectar seu banco"); nas seguintes, só confirma o pagamento.

import { useEffect, useRef, useState } from 'react';
import { formatarReais } from '@/lib/dinheiro';

export function BancoFicticio({
  txid,
  valorCentavos,
  conectado,
  aoConectar,
  aoFechar,
  aoPagar,
  automatico = false,
}: {
  txid: string;
  valorCentavos: number;
  /** A pessoa já autorizou o Pix por biometria antes? Se não, a primeira tela é a autorização. */
  conectado: boolean;
  aoConectar: () => Promise<void>;
  aoFechar: () => void;
  aoPagar: () => Promise<{ pago: boolean; mensagem: string }>;
  /** Piloto automático do palco: autoriza (se preciso) e paga sozinho, um toque a cada 2 s (dá para ler a tela). */
  automatico?: boolean;
}) {
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const emAndamento = useRef(false);

  async function conectar() {
    setEnviando(true);
    setRecusa(null);
    try {
      await aoConectar();
    } catch {
      setRecusa('Não foi possível autorizar agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  async function pagar() {
    // Um toque só: um segundo toque enquanto o primeiro Pix é enviado não manda outro Pix.
    if (emAndamento.current) return;
    emAndamento.current = true;
    setEnviando(true);
    setRecusa(null);
    try {
      const r = await aoPagar();
      if (!r.pago) setRecusa(r.mensagem);
    } catch {
      setRecusa('Não foi possível completar o Pix agora.');
    } finally {
      emAndamento.current = false;
      setEnviando(false);
    }
  }

  // Piloto: os mesmos "toques" (conectar, depois pagar). Para numa recusa, que fica na tela.
  const toques = useRef({ conectar, pagar });
  useEffect(() => {
    toques.current = { conectar, pagar };
  });
  useEffect(() => {
    if (!automatico || enviando || recusa) return;
    const t = setTimeout(() => void (conectado ? toques.current.pagar() : toques.current.conectar()), 1500);
    return () => clearTimeout(t);
  }, [automatico, conectado, enviando, recusa]);

  // Visual de folha nativa do celular (fonte do sistema, lista agrupada, azul do sistema), para a pessoa
  // sentir que saiu do app da Glina e está no próprio banco. Sem marca de banco real.
  const sistema = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif' };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
      role="dialog"
      aria-modal
      aria-label="Banco de teste"
      style={sistema}
      onClick={(e) => {
        // Tocar fora da folha fecha, como numa folha do sistema (menos durante o envio).
        if (e.target === e.currentTarget && !enviando) aoFechar();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !enviando) aoFechar();
      }}
    >
      <div className="folha w-full max-w-[460px] rounded-t-[14px] bg-[#F2F2F7] px-4 pb-8 pt-2 text-black shadow-2xl">
        <div className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-[#C7C7CC]" aria-hidden />
        <div className="relative mb-4 flex h-11 items-center justify-center">
          <button onClick={aoFechar} disabled={enviando} className="absolute left-0 px-1 py-2 text-[17px] text-[#007AFF] disabled:opacity-40" autoFocus>
            Cancelar
          </button>
          <span className="text-[17px] font-semibold">{conectado ? 'Pix' : 'Conectar à Glina'}</span>
        </div>
        <div className="mb-1 px-4 text-[13px] uppercase tracking-[0.02em] text-[#6D6D72]">Banco de teste · simula o Pix por biometria do Open Finance</div>

        {conectado ? (
          <>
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
          </>
        ) : (
          <>
            <div className="rounded-[10px] bg-white px-4 py-4 text-[16px] leading-snug">
              <p>
                A <b>Glina (demonstração)</b> quer iniciar pagamentos Pix na sua conta. Cada pagamento continua precisando da sua confirmação.
              </p>
            </div>
            <div className="mt-4 overflow-hidden rounded-[10px] bg-white text-[16px]">
              <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
                <span>Confirmação</span>
                <span className="text-[#6D6D72]">rosto ou digital</span>
              </div>
              <div className="ml-4 h-px bg-[#C6C6C8]" />
              <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
                <span>Limite por dia</span>
                <span className="text-[#6D6D72]">R$ 50.000</span>
              </div>
              <div className="ml-4 h-px bg-[#C6C6C8]" />
              <div className="flex items-center justify-between gap-4 px-4 py-[11px]">
                <span>Validade</span>
                <span className="text-[#6D6D72]">12 meses · cancele quando quiser</span>
              </div>
            </div>
            <p className="mt-3 px-4 text-[13px] leading-snug text-[#6D6D72]">
              Só na primeira vez. No banco de verdade, esta autorização abre o app do banco uma única vez; depois, o Pix é confirmado aqui mesmo.
            </p>
          </>
        )}

        {recusa && (
          <div role="alert" className="mt-4 rounded-[10px] bg-white px-4 py-3 text-[15px] text-[#FF3B30]">
            {recusa}
          </div>
        )}
        {conectado ? (
          <button
            onClick={pagar}
            disabled={enviando}
            className="mt-6 flex min-h-[50px] w-full items-center justify-center rounded-[12px] bg-[#007AFF] text-[17px] font-semibold text-white disabled:opacity-60"
          >
            {enviando ? 'Enviando Pix…' : 'Pagar agora'}
          </button>
        ) : (
          <button
            onClick={conectar}
            disabled={enviando}
            className="mt-6 flex min-h-[50px] w-full items-center justify-center rounded-[12px] bg-[#007AFF] text-[17px] font-semibold text-white disabled:opacity-60"
            data-testid="conectar-banco"
          >
            {enviando ? 'Autorizando…' : 'Autorizar'}
          </button>
        )}
        <p className="mt-3 text-center text-[13px] text-[#6D6D72]">Banco de teste · nenhum dinheiro real é movimentado.</p>
      </div>
    </div>
  );
}
