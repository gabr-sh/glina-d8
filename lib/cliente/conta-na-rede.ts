'use client';

// Rede real: operações da própria conta do investidor (Coinbase Smart Wallet), assinadas pela chave
// deste aparelho, com a taxa paga pela Glina (patrocínio). Vale para o resgate e para as mudanças de
// proteção (outro aparelho, ativar a recuperação, cancelar um pedido).
//
// A conta pode ter várias chaves: a do segundo aparelho, ou a que entrou por uma recuperação. Por
// isso o endereço e a posição da chave vêm do servidor, e não são recalculados a partir dela.

import { createPublicClient, http, type Address, type Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { createBundlerClient, toCoinbaseSmartAccount, toWebAuthnAccount, type P256Credential } from 'viem/account-abstraction';
import type { AcessoLocal } from './acesso';

type MinhaChave = { conta: Address; indice: number } | null;

async function minhaChave(acesso: AcessoLocal): Promise<MinhaChave> {
  try {
    const r = await fetch('/api/protecao');
    if (!r.ok) return null;
    const e = (await r.json()) as { conta: Address; dispositivos: { indice: number; credencialId: string | null }[] };
    const d = e.dispositivos.find((x) => x.credencialId === acesso.credencialId);
    return d ? { conta: e.conta, indice: d.indice } : null;
  } catch {
    return null;
  }
}

export async function enviarChamadasDaConta(acesso: AcessoLocal, chamadas: { to: Address; data: Hex }[]) {
  const client = createPublicClient({ chain: baseSepolia, transport: http() });
  const owner =
    acesso.tipo === 'passkey'
      ? toWebAuthnAccount({
          credential: { id: acesso.credencialId, publicKey: acesso.chavePublica } as unknown as P256Credential,
          rpId: window.location.hostname,
        })
      : privateKeyToAccount(acesso.chavePrivada);
  const chave = await minhaChave(acesso);
  // Chave principal original: o endereço sai dela (e a conta pode ser criada na primeira operação).
  // Outra chave: usa o endereço da conta e a posição desta chave nela.
  const account = await toCoinbaseSmartAccount({
    client,
    owners: [owner],
    version: '1.1',
    ...(chave && chave.indice > 0 ? { address: chave.conta, ownerIndex: chave.indice } : {}),
  });
  const bundler = createBundlerClient({ account, client, chain: baseSepolia, paymaster: true, transport: http(`${window.location.origin}/api/bundler`) });
  const hash = await bundler.sendUserOperation({ calls: chamadas.map((c) => ({ to: c.to, data: c.data })) });
  const recibo = await bundler.waitForUserOperationReceipt({ hash, timeout: 60_000 });
  if (!recibo.success) throw new Error('A rede recusou a operação.');
  return recibo.receipt.transactionHash;
}
