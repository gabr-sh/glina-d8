'use client';

// Bloco 1 — Prova técnica do D-8
// Pergunta: a passkey (Face ID) assina uma operação patrocinada (sem gás do usuário)
// numa conta inteligente na Base Sepolia, num iPhone real?
//
// A operação de teste é inofensiva: approve(0) no contrato oficial de USDC da Base Sepolia.
// Não exige saldo, não move nada e dispensa publicar um contrato próprio só para o teste.

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPublicClient, encodeFunctionData, http, type Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import {
  createBundlerClient,
  createWebAuthnCredential,
  toCoinbaseSmartAccount,
  toWebAuthnAccount,
  type P256Credential,
} from 'viem/account-abstraction';

const USDC_BASE_SEPOLIA = '0x036CbD53842c5426634e7929541eC2318f3dCF7e' as const;
const ENDERECO_NEUTRO = '0x000000000000000000000000000000000000dEaD' as const;
const APPROVE_ABI = [
  {
    type: 'function',
    name: 'approve',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'value', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
  },
] as const;
const STORAGE_KEY = 'glina-d8-passkey-teste';
const EXPLORADOR = 'https://sepolia.basescan.org';

type CredencialSalva = { id: string; publicKey: Hex };

function detectarNavegadorEmbutido(ua: string): string | null {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV/i.test(ua)) return 'Facebook';
  if (/LinkedInApp/i.test(ua)) return 'LinkedIn';
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  return null;
}

const textoErro = (e: unknown) => (e instanceof Error ? e.message : String(e));
const segundos = (inicio: number, fim: number) => ((fim - inicio) / 1000).toFixed(1);

export default function TestePasskey() {
  const [credencial, setCredencial] = useState<CredencialSalva | null>(null);
  const [endereco, setEndereco] = useState('');
  const [txHash, setTxHash] = useState('');
  const [embutido, setEmbutido] = useState<string | null>(null);
  const [navegador, setNavegador] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [log, setLog] = useState<string[]>([]);

  const publicClient = useMemo(
    () => createPublicClient({ chain: baseSepolia, transport: http() }),
    [],
  );

  const registrar = (msg: string) =>
    setLog((l) => [`${new Date().toLocaleTimeString('pt-BR')}  ${msg}`, ...l]);

  async function montarConta(c: CredencialSalva) {
    const owner = toWebAuthnAccount({ credential: c as unknown as P256Credential });
    return toCoinbaseSmartAccount({ client: publicClient, owners: [owner], version: '1.1' });
  }

  useEffect(() => {
    setNavegador(navigator.userAgent);
    setEmbutido(detectarNavegadorEmbutido(navigator.userAgent));
    try {
      const salvo = localStorage.getItem(STORAGE_KEY);
      if (salvo) setCredencial(JSON.parse(salvo) as CredencialSalva);
    } catch {
      // localStorage indisponível: segue sem credencial salva
    }
  }, []);

  useEffect(() => {
    if (!credencial) return;
    montarConta(credencial)
      .then((conta) => setEndereco(conta.address))
      .catch((e) => registrar('❌ Erro ao montar a conta: ' + textoErro(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credencial]);

  async function criarPasskey() {
    setOcupado(true);
    const t0 = performance.now();
    try {
      registrar('Pedindo Face ID para criar a passkey…');
      const cred = await createWebAuthnCredential({ name: 'Glina D-8 (teste)' });
      const salva: CredencialSalva = { id: cred.id, publicKey: cred.publicKey };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(salva));
      setCredencial(salva);
      registrar(`✅ Passkey criada em ${segundos(t0, performance.now())} s.`);
    } catch (e) {
      registrar('❌ Erro ao criar passkey: ' + textoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  async function enviarOperacao() {
    if (!credencial) return;
    setOcupado(true);
    setTxHash('');
    const t0 = performance.now();
    try {
      const account = await montarConta(credencial);
      const bundlerClient = createBundlerClient({
        account,
        client: publicClient,
        chain: baseSepolia,
        paymaster: true, // o endpoint do CDP faz bundler + paymaster
        transport: http(`${window.location.origin}/api/bundler`),
      });

      registrar('Pedindo Face ID para assinar a operação…');
      const hash = await bundlerClient.sendUserOperation({
        calls: [
          {
            to: USDC_BASE_SEPOLIA,
            data: encodeFunctionData({
              abi: APPROVE_ABI,
              functionName: 'approve',
              args: [ENDERECO_NEUTRO, BigInt(0)],
            }),
          },
        ],
      });
      const t1 = performance.now();
      registrar(`Assinada e enviada em ${segundos(t0, t1)} s. Aguardando confirmação…`);

      const recibo = await bundlerClient.waitForUserOperationReceipt({ hash });
      const t2 = performance.now();
      setTxHash(recibo.receipt.transactionHash);
      registrar(
        `${recibo.success ? '✅ Confirmada' : '❌ Falhou na rede'} em ${segundos(t1, t2)} s ` +
          `(total ${segundos(t0, t2)} s).`,
      );
    } catch (e) {
      registrar('❌ Erro ao enviar: ' + textoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  function apagarPasskeyLocal() {
    localStorage.removeItem(STORAGE_KEY);
    setCredencial(null);
    setEndereco('');
    setTxHash('');
    registrar('Credencial local apagada (a passkey continua no iCloud; apague em Ajustes → Senhas se quiser).');
  }

  const botao = (ativo: boolean): CSSProperties => ({
    width: '100%',
    padding: '16px',
    fontSize: 17,
    borderRadius: 12,
    border: 'none',
    marginBottom: 12,
    background: ativo ? '#0F6E56' : '#B4B2A9',
    color: '#fff',
  });

  return (
    <main style={{ maxWidth: 480, margin: '0 auto', padding: 20, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22 }}>Prova técnica D-8</h1>
      <p style={{ color: '#5F5E5A' }}>Passkey + conta inteligente + gás patrocinado na Base Sepolia.</p>

      {embutido && (
        <div style={{ background: '#FAEEDA', color: '#633806', padding: 12, borderRadius: 10, marginBottom: 16 }}>
          Você abriu pelo navegador do {embutido}. Teste também aqui, mas anote o resultado: é aqui que a passkey costuma falhar.
        </div>
      )}

      <button style={botao(!ocupado && !credencial)} disabled={ocupado || !!credencial} onClick={criarPasskey}>
        1. Criar passkey (Face ID)
      </button>
      <button style={botao(!ocupado && !!credencial)} disabled={ocupado || !credencial} onClick={enviarOperacao}>
        2. Enviar operação patrocinada
      </button>

      <section style={{ fontSize: 14, lineHeight: 1.6, marginTop: 8 }}>
        <div><b>Passkey:</b> {credencial ? 'criada neste aparelho' : 'ainda não criada'}</div>
        <div style={{ wordBreak: 'break-all' }}>
          <b>Conta inteligente:</b>{' '}
          {endereco ? (
            <a href={`${EXPLORADOR}/address/${endereco}`} target="_blank" rel="noreferrer">{endereco}</a>
          ) : (
            '—'
          )}
        </div>
        {txHash && (
          <div style={{ wordBreak: 'break-all' }}>
            <b>Transação:</b>{' '}
            <a href={`${EXPLORADOR}/tx/${txHash}`} target="_blank" rel="noreferrer">{txHash}</a>
          </div>
        )}
      </section>

      <h2 style={{ fontSize: 16, marginTop: 24 }}>Registro</h2>
       <pre style={{ background: '#F1EFE8', color: '#2C2C2A', padding: 12, borderRadius: 10, fontSize: 12, whiteSpace: 'pre-wrap' }}>        {log.length ? log.join('\n') : 'Nada ainda.'}
      </pre>

      <details style={{ fontSize: 12, color: '#5F5E5A', marginTop: 12 }}>
        <summary>Navegador detectado</summary>
        <div style={{ wordBreak: 'break-all' }}>{navegador}</div>
      </details>

      {credencial && (
        <button
          style={{ ...botao(true), background: 'transparent', color: '#993C1D', border: '1px solid #993C1D', marginTop: 16 }}
          disabled={ocupado}
          onClick={apagarPasskeyLocal}
        >
          Apagar credencial local (recomeçar teste)
        </button>
      )}
    </main>
  );
}
