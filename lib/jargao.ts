// Termos que o investidor nunca vê nas telas de compra (exigência do desafio: "sem nunca ver
// termos técnicos"). Usado pelo linter do código (scripts/linter-jargao.mjs) e pelo teste de
// navegador, que lê o texto realmente renderizado. A camada "Detalhes técnicos" é a exceção.

export const TERMOS_PROIBIDOS = [
  'blockchain',
  'cripto',
  'crypto',
  'token',
  'tokeniza',
  'carteira',
  'wallet',
  'gás',
  'gas fee',
  'taxa de gás',
  'seed',
  'frase de recuperação',
  'frase secreta',
  'chave privada',
  'private key',
  'metamask',
  'hash',
  'smart contract',
  'contrato inteligente',
  'nft',
  'web3',
  'on-chain',
  'onchain',
  'mint',
  'ethereum',
  'testnet',
  'bundler',
  'paymaster',
  'passkey',
  'webauthn',
  'userop',
  '0x',
];

export function encontrarJargao(texto: string): string[] {
  const t = texto.toLowerCase();
  return TERMOS_PROIBIDOS.filter((termo) => {
    if (termo === '0x') return /\b0x[0-9a-f]{6,}/i.test(texto);
    const re = new RegExp(`(^|[^a-zà-ú])${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    return re.test(t);
  });
}
