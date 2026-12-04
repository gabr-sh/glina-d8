// Configuração central. Nada de segredo tem valor real no código: os padrões abaixo
// servem só para a demo local e para os testes, e são substituídos por variáveis na Vercel.

export type ModoRede = 'simulada' | 'base-sepolia';

const env = (k: string) => process.env[k]?.trim() || undefined;

export const config = {
  /** "simulada" funciona sem chave nenhuma; "base-sepolia" exige COTA_GLINA_ADDRESS e EMISSOR_PRIVATE_KEY. */
  get modoRede(): ModoRede {
    const pedido = env('MODO_REDE');
    if (pedido === 'simulada') return 'simulada';
    if (env('COTA_GLINA_ADDRESS') && env('EMISSOR_PRIVATE_KEY')) return 'base-sepolia';
    return 'simulada';
  },
  get databaseUrl() {
    return env('DATABASE_URL');
  },
  get pgliteDir() {
    // Em dev, persiste em disco para o teste "reinicie o servidor e repita o webhook".
    return env('PGLITE_DIR') ?? (process.env.NODE_ENV === 'development' ? '.data/pglite' : undefined);
  },
  get segredoWebhook() {
    return env('PIX_WEBHOOK_SECRET') ?? 'demo-segredo-webhook-pix-nao-usar-em-producao';
  },
  get segredoSessao() {
    return env('SESSAO_SECRET') ?? 'demo-segredo-sessao-nao-usar-em-producao';
  },
  get rpcBaseSepolia() {
    return env('BASE_SEPOLIA_RPC_URL') ?? 'https://sepolia.base.org';
  },
  get cdpRpcUrl() {
    return env('CDP_RPC_URL');
  },
  get cotaGlinaAddress() {
    return env('COTA_GLINA_ADDRESS') as `0x${string}` | undefined;
  },
  get cotaGlinaBlocoInicial() {
    return BigInt(env('COTA_GLINA_BLOCO_INICIAL') ?? '0');
  },
  get emissorPrivateKey() {
    return env('EMISSOR_PRIVATE_KEY') as `0x${string}` | undefined;
  },
  /** Carência do resgate. O texto de produto fala em 30 dias; a demo usa 2 minutos. */
  get carenciaSegundos() {
    return Number(env('CARENCIA_SEGUNDOS') ?? 120);
  },
  /** Validade da cobrança Pix simulada. */
  get expiracaoCobrancaSegundos() {
    return Number(env('COBRANCA_EXPIRACAO_SEGUNDOS') ?? 600);
  },
  // ── Glina Settlement ──
  /** Chave de compliance (atesta a elegibilidade). Na rede real, obrigatória para a liquidação v2. */
  get compliancePrivateKey() {
    return (env('COMPLIANCE_PRIVATE_KEY') ?? (this.modoRede === 'simulada' ? CHAVES_DEMO.compliance : undefined)) as `0x${string}` | undefined;
  },
  /** Chave do atestador de pagamento (assina só depois de conferir o Pix). Diferente da de compliance. */
  get atestadorPrivateKey() {
    return (env('ATESTADOR_PRIVATE_KEY') ?? (this.modoRede === 'simulada' ? CHAVES_DEMO.atestador : undefined)) as `0x${string}` | undefined;
  },
  /** Rede simulada: segundos até o bloco da emissão ficar "finalizado" (libera o repasse). */
  get finalizacaoSimuladaSegundos() {
    return Number(env('FINALIZACAO_SIMULADA_SEGUNDOS') ?? 6);
  },
  /** PSP simulado: segundos até a devolução pedida ser liquidada. */
  get devolucaoSimuladaSegundos() {
    return Number(env('DEVOLUCAO_SIMULADA_SEGUNDOS') ?? 4);
  },
  // ── Glina Recovery ──
  get recoveryControllerAddress() {
    return env('RECOVERY_CONTROLLER_ADDRESS') as `0x${string}` | undefined;
  },
  /** Guardião "Verificação Glina": só assina depois de conferir a identidade de novo. */
  get guardiaoGlinaPrivateKey() {
    return (env('GUARDIAO_GLINA_PRIVATE_KEY') ?? (this.modoRede === 'simulada' ? CHAVES_DEMO.guardiaoGlina : undefined)) as `0x${string}` | undefined;
  },
  /** DEMONSTRAÇÃO: faz o papel da "pessoa de confiança" (no produto, é a carteira dela). */
  get guardiaoConfiancaDemoPrivateKey() {
    return (env('GUARDIAO_CONFIANCA_DEMO_PRIVATE_KEY') ?? (this.modoRede === 'simulada' ? CHAVES_DEMO.guardiaoConfianca : undefined)) as
      | `0x${string}`
      | undefined;
  },
  /** Espera entre o quórum e a troca da chave. Produto: 72 h; demonstração: 2 minutos. */
  get recuperacaoEsperaSegundos() {
    return Number(env('RECUPERACAO_ESPERA_SEGUNDOS') ?? 120);
  },
  /** Origens aceitas na verificação das assinaturas de passkey. */
  get origensPermitidas(): string[] | undefined {
    const o = env('ORIGENS_PERMITIDAS');
    return o ? o.split(',').map((s) => s.trim()) : undefined;
  },
};

export const EXPLORADOR_BASE_SEPOLIA = 'https://sepolia.basescan.org';

/**
 * Chaves PÚBLICAS de demonstração, usadas só na rede simulada (nunca na rede real: lá, sem as
 * variáveis de ambiente, o servidor não usa a liquidação v2 nem a recuperação). Cada papel tem a
 * sua chave, para a simulação seguir a mesma regra do contrato: compliance ≠ atestador.
 */
export const CHAVES_DEMO = {
  compliance: '0x' + '11'.repeat(31) + '01',
  atestador: '0x' + '11'.repeat(31) + '02',
  guardiaoGlina: '0x' + '11'.repeat(31) + '03',
  guardiaoConfianca: '0x' + '11'.repeat(31) + '04',
} as const;

/** Endereço usado como "contrato" no domínio EIP-712 da rede simulada. */
export const CONTRATO_SIMULADO = '0x00000000000000000000000000000000000c07a1' as const;
