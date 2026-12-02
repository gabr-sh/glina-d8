// Endereço da conta do investidor. A passkey (ou, no modo sem biometria, uma chave guardada
// no navegador) é a dona de uma conta inteligente Coinbase v1.1. O endereço é determinístico:
// existe antes mesmo de a conta ir para a rede, e ninguém além da dona consegue movê-la.

import { createPublicClient, http, keccak256, getAddress, type Hex, type Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { toCoinbaseSmartAccount, toWebAuthnAccount, type P256Credential } from 'viem/account-abstraction';
import { config } from './config';

export async function enderecoDaConta(credencialId: string, chavePublica: string, tipo: 'passkey' | 'local'): Promise<string> {
  try {
    const client = createPublicClient({ chain: baseSepolia, transport: http(config.rpcBaseSepolia, { timeout: 4000 }) });
    const owner =
      tipo === 'passkey'
        ? toWebAuthnAccount({ credential: { id: credencialId, publicKey: chavePublica as Hex } as unknown as P256Credential })
        : (chavePublica as Address);
    const conta = await toCoinbaseSmartAccount({ client, owners: [owner], version: '1.1' });
    return conta.address;
  } catch (e) {
    // Na rede real o endereço precisa ser o da conta inteligente; na simulada, derivamos um.
    if (config.modoRede === 'base-sepolia') throw e;
    return getAddress('0x' + keccak256(chavePublica as Hex).slice(-40));
  }
}
