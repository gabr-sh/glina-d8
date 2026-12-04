'use client';

// Rede real: o resgate é uma operação da conta do investidor, assinada pela passkey dele,
// com a taxa de rede paga pela Glina (patrocínio). Mesmo caminho validado no Bloco 1.

import { encodeFunctionData, type Hex, type Address } from 'viem';
import { COTA_GLINA_ABI } from '../rede/abi';
import type { AcessoLocal } from './acesso';
import { enviarChamadasDaConta } from './conta-na-rede';

export async function enviarResgateNaRede(acesso: AcessoLocal, op: { contrato: Address; resgateId: Hex; quantidade: string }) {
  const data = encodeFunctionData({ abi: COTA_GLINA_ABI, functionName: 'solicitarResgate', args: [op.resgateId, BigInt(op.quantidade)] });
  try {
    return await enviarChamadasDaConta(acesso, [{ to: op.contrato, data }]);
  } catch (e) {
    if (e instanceof Error && e.message === 'A rede recusou a operação.') throw new Error('A rede recusou o pedido de resgate.');
    throw e;
  }
}
