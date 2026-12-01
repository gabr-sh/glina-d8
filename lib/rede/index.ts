// Adaptadores de rede trocáveis. O resto do sistema só conhece a interface `Rede`.
//
// - RedeSimulada: espelha as regras do contrato CotaGlina num livro-razão no Postgres
//   (PRIMARY KEY no pagamentoId = o mesmo "PagamentoJaProcessado" do contrato). Usada no CI,
//   nos testes e quando não há chave de emissor configurada.
// - RedeBaseSepolia: chama o contrato publicado na rede de teste.
// - comCaos(): decora qualquer uma das duas com as falhas ligadas no painel de caos.
//   As falhas acontecem ANTES do envio (indisponível, rejeitada) ou DEPOIS do envio real
//   (resposta perdida) — nunca se forja um resultado.

import { createHash } from 'node:crypto';
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  http,
  keccak256,
  toHex,
  parseEventLogs,
  type Hex,
  type Address,
} from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount, nonceManager } from 'viem/accounts';
import { COTA_GLINA_ABI } from './abi';
import type { Db } from '../db';
import { config, EXPLORADOR_BASE_SEPOLIA } from '../config';
import type { ConfigCaos } from '../caos';

export class ErroRedeIndisponivel extends Error {
  constructor(msg = 'rede indisponível') {
    super(msg);
  }
}
export class ErroTransacaoRejeitada extends Error {}
export class ErroJaEmitido extends Error {}
/** A transação foi enviada, mas não sabemos o resultado (timeout, queda). Exige reconciliação. */
export class ErroResultadoDesconhecido extends Error {}

export type Emissao = { txHash: string };
export type RegistroResgate = {
  txHash: string;
  cotista: string;
  quantidade: bigint;
  valorCotaCentavos: number;
  resgateId: Hex;
};

export interface Rede {
  readonly nome: 'simulada' | 'base-sepolia';
  readonly descricao: string;
  emitir(
    p: { pagamentoId: Hex; para: string; quantidade: bigint },
    aoEnviar: (txHash: string) => Promise<void>,
  ): Promise<Emissao>;
  /** Reconciliação: a emissão deste pagamento já existe na rede? */
  buscarEmissao(pagamentoId: Hex, dica?: string | null): Promise<Emissao | null>;
  /** Lê o evento ResgateSolicitado (validação da custódia). */
  buscarResgate(resgateId: Hex, dica?: string | null): Promise<RegistroResgate | null>;
  /** Somente rede simulada: registra o resgate como se a conta do cotista tivesse enviado. */
  registrarResgateSimulado?(p: { resgateId: Hex; cotista: string; quantidade: bigint }): Promise<string>;
  valorCotaCentavos(): Promise<number>;
  linkTransacao(txHash: string): string;
}

export const idDeRede = (texto: string) => keccak256(toHex(texto));

const VALOR_COTA_DEMO = 1000;

// ───────────────────────── Rede simulada ─────────────────────────

export class RedeSimulada implements Rede {
  readonly nome = 'simulada' as const;
  readonly descricao = 'Rede simulada (espelho do contrato CotaGlina)';
  constructor(
    private db: Db,
    private latenciaMs = Number(process.env.SIM_LATENCIA_MS ?? 900),
  ) {}

  private hash(semente: string) {
    return '0x' + createHash('sha256').update(semente).digest('hex');
  }

  private esperar() {
    return new Promise((r) => setTimeout(r, this.latenciaMs));
  }

  async emitir(p: { pagamentoId: Hex; para: string; quantidade: bigint }, aoEnviar: (tx: string) => Promise<void>) {
    const txHash = this.hash('emissao:' + p.pagamentoId);
    await aoEnviar(txHash);
    await this.esperar();
    const r = await this.db.query(
      `INSERT INTO rede_simulada_emissoes (pagamento_id, tx_hash, para, quantidade, valor_cota_centavos)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (pagamento_id) DO NOTHING RETURNING tx_hash`,
      [p.pagamentoId, txHash, p.para, p.quantidade.toString(), VALOR_COTA_DEMO],
    );
    if (!r.length) throw new ErroJaEmitido('PagamentoJaProcessado');
    return { txHash };
  }

  async buscarEmissao(pagamentoId: Hex) {
    const r = await this.db.query<{ tx_hash: string }>('SELECT tx_hash FROM rede_simulada_emissoes WHERE pagamento_id = $1', [
      pagamentoId,
    ]);
    return r[0] ? { txHash: r[0].tx_hash } : null;
  }

  async registrarResgateSimulado(p: { resgateId: Hex; cotista: string; quantidade: bigint }) {
    const txHash = this.hash('resgate:' + p.resgateId);
    await this.esperar();
    const r = await this.db.query(
      `INSERT INTO rede_simulada_resgates (resgate_id, tx_hash, cotista, quantidade, valor_cota_centavos)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (resgate_id) DO NOTHING RETURNING tx_hash`,
      [p.resgateId, txHash, p.cotista, p.quantidade.toString(), VALOR_COTA_DEMO],
    );
    if (!r.length) throw new ErroTransacaoRejeitada('ResgateJaRegistrado');
    return txHash;
  }

  async buscarResgate(resgateId: Hex) {
    const r = await this.db.query<{ tx_hash: string; cotista: string; quantidade: string; valor_cota_centavos: number }>(
      'SELECT tx_hash, cotista, quantidade::text, valor_cota_centavos FROM rede_simulada_resgates WHERE resgate_id = $1',
      [resgateId],
    );
    const l = r[0];
    return l
      ? { txHash: l.tx_hash, cotista: l.cotista, quantidade: BigInt(l.quantidade), valorCotaCentavos: l.valor_cota_centavos, resgateId }
      : null;
  }

  async valorCotaCentavos() {
    return VALOR_COTA_DEMO;
  }

  linkTransacao(txHash: string) {
    return `/registro/${txHash}`;
  }
}

// ───────────────────────── Base Sepolia (rede de teste real) ─────────────────────────

function ehErroDeConexao(e: unknown) {
  const m = String((e as Error)?.message ?? e).toLowerCase();
  return /fetch failed|timeout|timed out|econn|enotfound|network|socket|503|502|429/.test(m);
}

export class RedeBaseSepolia implements Rede {
  readonly nome = 'base-sepolia' as const;
  readonly descricao = 'Base Sepolia (rede de teste pública)';
  private pub;
  private carteira;
  private endereco: Address;

  constructor() {
    if (!config.cotaGlinaAddress || !config.emissorPrivateKey) throw new Error('Rede real sem configuração.');
    this.endereco = config.cotaGlinaAddress;
    const transport = http(config.rpcBaseSepolia, { timeout: 15_000, retryCount: 1 });
    this.pub = createPublicClient({ chain: baseSepolia, transport });
    this.carteira = createWalletClient({
      chain: baseSepolia,
      transport,
      account: privateKeyToAccount(config.emissorPrivateKey, { nonceManager }),
    });
  }

  async emitir(p: { pagamentoId: Hex; para: string; quantidade: bigint }, aoEnviar: (tx: string) => Promise<void>) {
    const para = p.para as Address;
    const chamadas = [
      encodeFunctionData({ abi: COTA_GLINA_ABI, functionName: 'aprovarConta', args: [para] }),
      encodeFunctionData({ abi: COTA_GLINA_ABI, functionName: 'emitir', args: [p.pagamentoId, para, p.quantidade] }),
    ];
    let txHash: Hex;
    try {
      // Simula antes de enviar: erros de regra (ex.: PagamentoJaProcessado) aparecem sem gastar nada.
      const { request } = await this.pub.simulateContract({
        account: this.carteira.account,
        address: this.endereco,
        abi: COTA_GLINA_ABI,
        functionName: 'multicall',
        args: [chamadas],
      });
      txHash = await this.carteira.writeContract(request);
    } catch (e) {
      const m = String((e as Error)?.message ?? e);
      if (m.includes('PagamentoJaProcessado')) throw new ErroJaEmitido(m);
      if (ehErroDeConexao(e)) throw new ErroRedeIndisponivel(m);
      throw new ErroTransacaoRejeitada(m);
    }
    await aoEnviar(txHash);
    try {
      const recibo = await this.pub.waitForTransactionReceipt({ hash: txHash, timeout: 40_000 });
      if (recibo.status !== 'success') throw new ErroTransacaoRejeitada('transação revertida');
      return { txHash };
    } catch (e) {
      if (e instanceof ErroTransacaoRejeitada) throw e;
      throw new ErroResultadoDesconhecido(String((e as Error)?.message ?? e));
    }
  }

  async buscarEmissao(pagamentoId: Hex, dica?: string | null) {
    try {
      const processado = await this.pub.readContract({
        address: this.endereco,
        abi: COTA_GLINA_ABI,
        functionName: 'pagamentoProcessado',
        args: [pagamentoId],
      });
      if (!processado) return null;
      if (dica) return { txHash: dica };
      const logs = await this.pub.getContractEvents({
        address: this.endereco,
        abi: COTA_GLINA_ABI,
        eventName: 'CotasEmitidas',
        args: { pagamentoId },
        fromBlock: config.cotaGlinaBlocoInicial,
      });
      return { txHash: logs[0]?.transactionHash ?? 'confirmado-sem-hash' };
    } catch (e) {
      throw new ErroRedeIndisponivel(String((e as Error)?.message ?? e));
    }
  }

  async buscarResgate(resgateId: Hex, dica?: string | null) {
    if (!dica) return null;
    try {
      const recibo = await this.pub.getTransactionReceipt({ hash: dica as Hex });
      if (recibo.status !== 'success') return null;
      const eventos = parseEventLogs({ abi: COTA_GLINA_ABI, logs: recibo.logs, eventName: 'ResgateSolicitado' }).filter(
        (l) => l.address.toLowerCase() === this.endereco.toLowerCase() && l.args.resgateId === resgateId,
      );
      const ev = eventos[0];
      if (!ev) return null;
      return {
        txHash: dica,
        cotista: ev.args.cotista,
        quantidade: ev.args.quantidade,
        valorCotaCentavos: Number(ev.args.valorCotaCentavos),
        resgateId,
      };
    } catch (e) {
      throw new ErroRedeIndisponivel(String((e as Error)?.message ?? e));
    }
  }

  async valorCotaCentavos() {
    return Number(
      await this.pub.readContract({ address: this.endereco, abi: COTA_GLINA_ABI, functionName: 'valorCotaCentavos' }),
    );
  }

  linkTransacao(txHash: string) {
    return `${EXPLORADOR_BASE_SEPOLIA}/tx/${txHash}`;
  }
}

// ───────────────────────── Caos ─────────────────────────

export function comCaos(rede: Rede, caos: ConfigCaos['rede'], tentativa: number): Rede {
  if (!caos.indisponivel && !caos.quedaAposEnvio && !caos.rejeitar) return rede;
  return Object.assign(Object.create(Object.getPrototypeOf(rede)), rede, {
    async emitir(p: Parameters<Rede['emitir']>[0], aoEnviar: Parameters<Rede['emitir']>[1]) {
      if (caos.indisponivel) throw new ErroRedeIndisponivel('caos: rede indisponível (nada foi enviado)');
      if (caos.rejeitar) throw new ErroTransacaoRejeitada('caos: rede rejeitou a emissão (nada foi enviado)');
      const resultado = await rede.emitir(p, aoEnviar);
      if (caos.quedaAposEnvio && tentativa === 1) {
        throw new ErroResultadoDesconhecido('caos: emissão enviada, mas a resposta se perdeu');
      }
      return resultado;
    },
  }) as Rede;
}

// ───────────────────────── Fábrica ─────────────────────────

const g = globalThis as unknown as { __glinaRedeReal?: RedeBaseSepolia };

export function obterRede(db: Db): Rede {
  if (config.modoRede === 'base-sepolia') {
    g.__glinaRedeReal ??= new RedeBaseSepolia();
    return g.__glinaRedeReal;
  }
  return new RedeSimulada(db);
}
