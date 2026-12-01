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
  /** Origens aceitas na verificação das assinaturas de passkey. */
  get origensPermitidas(): string[] | undefined {
    const o = env('ORIGENS_PERMITIDAS');
    return o ? o.split(',').map((s) => s.trim()) : undefined;
  },
};

export const EXPLORADOR_BASE_SEPOLIA = 'https://sepolia.basescan.org';
