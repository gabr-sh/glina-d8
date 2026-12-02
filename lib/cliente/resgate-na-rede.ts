'use client';

// Rede real: o resgate é uma operação da conta do investidor, assinada pela passkey dele,
// com a taxa de rede paga pela Glina (patrocínio). Mesmo caminho validado no Bloco 1.

import { createPublicClient, http, type Hex, type Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { createBundlerClient, toCoinbaseSmartAccount, toWebAuthnAccount, type P256Credential } from 'viem/account-abstraction';
import { COTA_GLINA_ABI } from '../rede/abi';
import type { AcessoLocal } from './acesso';

export async function enviarResgateNaRede(acesso: AcessoLocal, op: { contrato: Address; resgateId: Hex; quantidade: string }) {
  const client = createPublicClient({ chain: baseSepolia, transport: http() });
  const owner =
    acesso.tipo === 'passkey'
      ? toWebAuthnAccount({
          credential: { id: acesso.credencialId, publicKey: acesso.chavePublica } as unknown as P256Credential,
          rpId: window.location.hostname,
        })
      : privateKeyToAccount(acesso.chavePrivada);
  const account = await toCoinbaseSmartAccount({ client, owners: [owner], version: '1.1' });
  const bundler = createBundlerClient({
    account,
    client,
    chain: baseSepolia,
    paymaster: true,
    transport: http(`${window.location.origin}/api/bundler`),
  });
  const hash = await bundler.sendUserOperation({
    calls: [{ to: op.contrato, abi: COTA_GLINA_ABI, functionName: 'solicitarResgate', args: [op.resgateId, BigInt(op.quantidade)] }],
  });
  const recibo = await bundler.waitForUserOperationReceipt({ hash, timeout: 60_000 });
  if (!recibo.success) throw new Error('A rede recusou o pedido de resgate.');
  return recibo.receipt.transactionHash;
}
