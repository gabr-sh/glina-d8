// Glina Recovery · a parte de rede: formato das chaves de dono, assinaturas EIP-712 dos guardiões e,
// na rede real, as chamadas ao GlinaRecoveryController (retransmitidas pelo servidor, que só paga a
// taxa: quem decide são as assinaturas dos guardiões, conferidas pelo contrato).
//
// Na rede simulada, o serviço espelha as mesmas regras no banco e confere as mesmas assinaturas.

import {
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  getAddress,
  http,
  parseAbi,
  recoverTypedDataAddress,
  type Address,
  type Hex,
} from 'viem';
import { baseSepolia } from 'viem/chains';
import { nonceManager, privateKeyToAccount } from 'viem/accounts';
import { config } from '../config';
import { RECOVERY_CONTROLLER_ABI } from './abi-recuperacao';

/** "Contrato" do domínio EIP-712 na rede simulada. */
export const CONTROLADOR_SIMULADO = '0x00000000000000000000000000000000000c07a2' as const;

/** O pedaço da conta Coinbase (MultiOwnable) que o servidor lê e o app chama. */
export const CONTA_MULTIDONO_ABI = parseAbi([
  'function addOwnerAddress(address owner)',
  'function addOwnerPublicKey(bytes32 x, bytes32 y)',
  'function isOwnerAddress(address account) view returns (bool)',
  'function isOwnerBytes(bytes account) view returns (bool)',
  'function ownerAtIndex(uint256 index) view returns (bytes)',
  'function nextOwnerIndex() view returns (uint256)',
]);

import { TIPOS_RECUPERACAO, type PedidoRecuperacao } from './tipos-recuperacao';

export { TIPOS_RECUPERACAO, type PedidoRecuperacao };

/**
 * Recuperação na rede real: contrato publicado + a chave da Verificação Glina. A pessoa de confiança
 * de demonstração (chave do servidor) não entra na rede real: lá, os guardiões são o kit de
 * emergência do investidor e a Verificação Glina (2 de 2), até a pessoa de confiança ser convidada.
 */
export function recuperacaoNaRedeReal() {
  return config.modoRede === 'base-sepolia' && !!config.recoveryControllerAddress && !!config.guardiaoGlinaPrivateKey;
}

/** A pessoa de confiança simulada (botão do ensaio do palco) só existe na rede simulada. */
export function temPessoaDeConfiancaDemo() {
  return config.modoRede === 'simulada' && !!config.guardiaoConfiancaDemoPrivateKey;
}

/** Disponível: na simulada sempre; na real, só com o controlador configurado. */
export function recuperacaoDisponivel() {
  return config.modoRede === 'simulada' || recuperacaoNaRedeReal();
}

export function enderecoControlador(): Address {
  return recuperacaoNaRedeReal() ? config.recoveryControllerAddress! : CONTROLADOR_SIMULADO;
}

export function dominioRecuperacao() {
  return { name: 'GlinaRecoveryController', version: '1', chainId: baseSepolia.id, verifyingContract: enderecoControlador() } as const;
}

/**
 * Bytes de dono, como a conta Coinbase guarda: passkey = (x, y) em 64 bytes; chave comum = endereço
 * em 32 bytes. A chave pública da passkey chega como x‖y (64 bytes) ou com o prefixo 0x04.
 */
export function bytesDoDono(tipo: 'passkey' | 'local' | 'endereco', chavePublica: string): Hex {
  if (tipo === 'passkey') {
    const h = chavePublica.toLowerCase().replace(/^0x/, '');
    const xy = h.length === 130 && h.startsWith('04') ? h.slice(2) : h;
    if (xy.length !== 128) throw new Error('chave de passkey em formato inesperado');
    return ('0x' + xy) as Hex;
  }
  return encodeAbiParameters([{ type: 'address' }], [getAddress(chavePublica)]);
}

export const enderecoGuardiaoGlina = () => privateKeyToAccount(config.guardiaoGlinaPrivateKey!).address;
export const enderecoGuardiaoConfiancaDemo = () => privateKeyToAccount(config.guardiaoConfiancaDemoPrivateKey!).address;

/** Assinatura de um guardião do servidor sobre o pedido exato (conta, chave nova, chave antiga, nonce). */
export function assinarComoGuardiao(papel: 'glina' | 'confianca', p: PedidoRecuperacao) {
  if (papel === 'confianca' && !temPessoaDeConfiancaDemo()) throw new Error('pessoa de confiança de demonstração indisponível');
  const chave = papel === 'glina' ? config.guardiaoGlinaPrivateKey! : config.guardiaoConfiancaDemoPrivateKey!;
  return privateKeyToAccount(chave).signTypedData({ domain: dominioRecuperacao(), types: TIPOS_RECUPERACAO, primaryType: 'Recuperacao', message: p });
}

export const quemAprovou = (p: PedidoRecuperacao, assinatura: Hex) =>
  recoverTypedDataAddress({ domain: dominioRecuperacao(), types: TIPOS_RECUPERACAO, primaryType: 'Recuperacao', message: p, signature: assinatura });

// ───────────────────────── Rede real ─────────────────────────

function clientes() {
  const transport = http(config.rpcBaseSepolia, { timeout: 15_000, retryCount: 1 });
  const pub = createPublicClient({ chain: baseSepolia, transport });
  const carteira = createWalletClient({ chain: baseSepolia, transport, account: privateKeyToAccount(config.emissorPrivateKey!, { nonceManager }) });
  return { pub, carteira };
}

const controlador = () => ({ address: config.recoveryControllerAddress!, abi: RECOVERY_CONTROLLER_ABI });

export async function lerNonce(conta: Address) {
  return (await clientes().pub.readContract({ ...controlador(), functionName: 'nonce', args: [conta] })) as bigint;
}

export async function lerGuardioes(conta: Address) {
  const { pub } = clientes();
  const [g, q] = await Promise.all([
    pub.readContract({ ...controlador(), functionName: 'guardioes', args: [conta] }) as Promise<readonly Address[]>,
    pub.readContract({ ...controlador(), functionName: 'quorum', args: [conta] }) as Promise<number>,
  ]);
  return { guardioes: g.map((x) => getAddress(x)), quorum: Number(q) };
}

export async function lerPedido(conta: Address) {
  const p = (await clientes().pub.readContract({ ...controlador(), functionName: 'pedido', args: [conta] })) as { digest: Hex; executavelEm: bigint };
  return { aberto: !/^0x0+$/.test(p.digest), digest: p.digest, executavelEm: Number(p.executavelEm) };
}

/** Índice de uma chave na conta (procura do mais novo para o mais antigo). null = não é dona. */
export async function indiceDoDono(conta: Address, dono: Hex): Promise<number | null> {
  const { pub } = clientes();
  const c = { address: conta, abi: CONTA_MULTIDONO_ABI } as const;
  if (!(await pub.readContract({ ...c, functionName: 'isOwnerBytes', args: [dono] }))) return null;
  const proximo = Number(await pub.readContract({ ...c, functionName: 'nextOwnerIndex' }));
  for (let i = proximo - 1; i >= 0; i--) {
    const b = await pub.readContract({ ...c, functionName: 'ownerAtIndex', args: [BigInt(i)] });
    if (b.toLowerCase() === dono.toLowerCase()) return i;
  }
  return null;
}

async function enviar(functionName: 'aprovarRecuperacao' | 'executar', args: readonly unknown[]) {
  const { pub, carteira } = clientes();
  const { request } = await pub.simulateContract({ ...controlador(), functionName, args, account: carteira.account } as never);
  const hash = await carteira.writeContract(request as never);
  const recibo = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (recibo.status !== 'success') throw new Error(`${functionName}: transação revertida`);
  return hash;
}

export const retransmitirAprovacao = (p: PedidoRecuperacao, guardiao: Address, assinatura: Hex) =>
  enviar('aprovarRecuperacao', [p.conta, p.novoDono, p.indiceAntigo, p.donoAntigo, guardiao, assinatura]);

export const executarNaRede = (conta: Address) => enviar('executar', [conta]);
