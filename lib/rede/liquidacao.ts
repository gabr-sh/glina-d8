// Glina Settlement · termos da liquidação e as duas atestações EIP-712 que o contrato exige.
// O mesmo formato vale para o CotaGlina v2 na Base Sepolia e para a rede simulada, que confere
// as assinaturas com as mesmas regras (papel certo, chaves diferentes, termos intactos, validade).

import { recoverTypedDataAddress, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';
import { config, CONTRATO_SIMULADO } from '../config';

export const TIPOS_LIQUIDACAO = {
  Liquidacao: [
    { name: 'pedidoId', type: 'bytes32' },
    { name: 'investidor', type: 'address' },
    { name: 'quantidade', type: 'uint256' },
    { name: 'valorCotaCentavos', type: 'uint256' },
    { name: 'pagamentoRef', type: 'bytes32' },
    { name: 'expiracao', type: 'uint64' },
  ],
} as const;

export type TermosLiquidacao = {
  pedidoId: Hex;
  investidor: Address;
  quantidade: bigint;
  valorCotaCentavos: bigint;
  pagamentoRef: Hex;
  expiracao: bigint;
};

export type LiquidacaoAssinada = {
  termos: TermosLiquidacao;
  assinaturaCompliance: Hex;
  assinaturaPagamento: Hex;
};

export function dominioLiquidacao() {
  return {
    name: 'CotaGlina',
    version: '2',
    chainId: baseSepolia.id,
    verifyingContract: (config.modoRede === 'base-sepolia' ? config.cotaGlinaAddress : CONTRATO_SIMULADO) as Address,
  } as const;
}

/** Liquidação v2 disponível: as duas chaves existem e são diferentes. */
export function liquidacaoConfigurada() {
  const c = config.compliancePrivateKey;
  const a = config.atestadorPrivateKey;
  return !!c && !!a && c.toLowerCase() !== a.toLowerCase();
}

export const enderecoCompliance = () => privateKeyToAccount(config.compliancePrivateKey!).address;
export const enderecoAtestador = () => privateKeyToAccount(config.atestadorPrivateKey!).address;

const assinar = (chave: Hex, termos: TermosLiquidacao) =>
  privateKeyToAccount(chave).signTypedData({ domain: dominioLiquidacao(), types: TIPOS_LIQUIDACAO, primaryType: 'Liquidacao', message: termos });

/** Compliance: atesta a elegibilidade (KYC aprovado) para estes termos exatos. */
export const atestarElegibilidade = (termos: TermosLiquidacao) => assinar(config.compliancePrivateKey!, termos);
/** Atestador de pagamento: atesta que o Pix destes termos foi conferido. */
export const atestarPagamento = (termos: TermosLiquidacao) => assinar(config.atestadorPrivateKey!, termos);

/** Recupera quem assinou (usado pela rede simulada para aplicar as regras do contrato). */
export const quemAssinou = (termos: TermosLiquidacao, assinatura: Hex) =>
  recoverTypedDataAddress({ domain: dominioLiquidacao(), types: TIPOS_LIQUIDACAO, primaryType: 'Liquidacao', message: termos, signature: assinatura });

/** JSON ⇄ termos (bigint vira texto no banco). */
export const termosParaJson = (t: TermosLiquidacao) => ({
  ...t,
  quantidade: t.quantidade.toString(),
  valorCotaCentavos: t.valorCotaCentavos.toString(),
  expiracao: t.expiracao.toString(),
});
export type TermosJson = ReturnType<typeof termosParaJson>;
export const termosDeJson = (t: TermosJson): TermosLiquidacao => ({
  ...t,
  quantidade: BigInt(t.quantidade),
  valorCotaCentavos: BigInt(t.valorCotaCentavos),
  expiracao: BigInt(t.expiracao),
});
