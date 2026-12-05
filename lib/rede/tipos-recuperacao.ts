// Formato da aprovação de recuperação (EIP-712), o mesmo que o GlinaRecoveryController confere.
// Fica separado do adaptador de rede para o app (navegador) assinar com o kit de emergência sem
// carregar nada do servidor.

import type { Address, Hex } from 'viem';

export const TIPOS_RECUPERACAO = {
  Recuperacao: [
    { name: 'conta', type: 'address' },
    { name: 'novoDono', type: 'bytes' },
    { name: 'indiceAntigo', type: 'uint256' },
    { name: 'donoAntigo', type: 'bytes' },
    { name: 'nonce', type: 'uint256' },
  ],
} as const;

export type PedidoRecuperacao = { conta: Address; novoDono: Hex; indiceAntigo: bigint; donoAntigo: Hex; nonce: bigint };

/** O pedido como trafega em JSON (os números grandes viram texto). */
export type TermosRecuperacao = { conta: Address; novoDono: Hex; indiceAntigo: string; donoAntigo: Hex; nonce: string };

export type DominioRecuperacao = { name: string; version: string; chainId: number; verifyingContract: Address };

export const termosDoPedido = (p: PedidoRecuperacao): TermosRecuperacao => ({
  conta: p.conta,
  novoDono: p.novoDono,
  indiceAntigo: p.indiceAntigo.toString(),
  donoAntigo: p.donoAntigo,
  nonce: p.nonce.toString(),
});

export const pedidoDosTermos = (t: TermosRecuperacao): PedidoRecuperacao => ({
  conta: t.conta,
  novoDono: t.novoDono,
  indiceAntigo: BigInt(t.indiceAntigo),
  donoAntigo: t.donoAntigo,
  nonce: BigInt(t.nonce),
});
