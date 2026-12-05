// Publica o CotaGlina v2 (liquidação atômica atestada + RecoveryLock) e o GlinaRecoveryController
// na Base Sepolia, configura os papéis e mostra tudo o que vai na Vercel.
//
// Uso (nenhuma chave vai para o repositório):
//   npx hardhat keystore set BASE_SEPOLIA_RPC_URL
//   npx hardhat keystore set PUBLICADOR_PRIVATE_KEY
//   npm run deploy:base-sepolia
//
// As chaves de compliance, atestador e guardiões são geradas aqui mesmo quando não forem passadas,
// e aparecem só no terminal, prontas para colar na Vercel. Para usar chaves que você já tem, passe
// COMPLIANCE_ADDRESS e ATESTADOR_ADDRESS (as privadas você mesma põe na Vercel).
//
// - EMISSOR_ADDRESS: chave do servidor (EMISSOR_PRIVATE_KEY na Vercel). Paga as taxas e envia.
//   Padrão: o emissor da publicação anterior (deployments/<rede>.json).
// - REGULADOR_ADDRESS: padrão, o regulador da publicação anterior.
// - COMPLIANCE ≠ ATESTADOR: o contrato recusa as duas assinaturas vindas da mesma chave.
// - RECUPERACAO_ESPERA_SEGUNDOS: espera da recuperação (padrão 120 = demonstração; produto: 259200 = 72 h).
import { network } from "hardhat";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";

const CARENCIA_DEMO = BigInt(process.env.CARENCIA_SEGUNDOS ?? 120); // texto: 30 dias; demo: 2 min
const VALOR_COTA_CENTAVOS = 1000n; // US$ 10,00 (catálogo fictício D-2)
const ESPERA_RECUPERACAO = BigInt(process.env.RECUPERACAO_ESPERA_SEGUNDOS ?? 120);

const { viem, networkName } = await network.connect();
const [publicador] = await viem.getWalletClients();

const arquivoAnterior = `deployments/${networkName}.json`;
const anterior: { emissor?: string; regulador?: string } = existsSync(arquivoAnterior)
  ? JSON.parse(readFileSync(arquivoAnterior, "utf8"))
  : {};
const emissor = (process.env.EMISSOR_ADDRESS ?? anterior.emissor ?? publicador.account.address) as Address;
const regulador = (process.env.REGULADOR_ADDRESS ?? anterior.regulador ?? publicador.account.address) as Address;

// Chaves novas, geradas só se não vierem de fora. As privadas nunca vão para arquivo.
const geradas: Record<string, Hex> = {};
function chaveNova(nome: string): Address {
  const privada = generatePrivateKey();
  geradas[nome] = privada;
  return privateKeyToAccount(privada).address;
}
const compliance = (process.env.COMPLIANCE_ADDRESS as Address | undefined) ?? chaveNova("COMPLIANCE_PRIVATE_KEY");
const atestador = (process.env.ATESTADOR_ADDRESS as Address | undefined) ?? chaveNova("ATESTADOR_PRIVATE_KEY");
if (compliance.toLowerCase() === atestador.toLowerCase()) throw new Error("COMPLIANCE_ADDRESS e ATESTADOR_ADDRESS precisam ser chaves diferentes.");
chaveNova("GUARDIAO_GLINA_PRIVATE_KEY");
chaveNova("GUARDIAO_CONFIANCA_DEMO_PRIVATE_KEY");

const pub = await viem.getPublicClient();
const blocoInicial = await pub.getBlockNumber();
console.log(`Rede: ${networkName} · publicador ${publicador.account.address} · bloco ${blocoInicial}`);

const cota = await viem.deployContract("CotaGlina", [publicador.account.address, CARENCIA_DEMO, VALOR_COTA_CENTAVOS]);
console.log(`CotaGlina v2 publicado em ${cota.address}`);
const controlador = await viem.deployContract("GlinaRecoveryController", [cota.address, ESPERA_RECUPERACAO]);
console.log(`GlinaRecoveryController publicado em ${controlador.address} (espera ${ESPERA_RECUPERACAO} s)`);

const papeis = [
  ["EMISSOR", await cota.read.EMISSOR_ROLE(), emissor],
  // O emissor mantém compliance para o caminho antigo (multicall) continuar funcionando como reserva.
  ["COMPLIANCE", await cota.read.COMPLIANCE_ROLE(), emissor],
  ["COMPLIANCE", await cota.read.COMPLIANCE_ROLE(), compliance],
  ["PAGAMENTO_ATESTADOR", await cota.read.PAGAMENTO_ATESTADOR_ROLE(), atestador],
  ["PRECIFICADOR", await cota.read.PRECIFICADOR_ROLE(), emissor],
  ["REGULADOR", await cota.read.REGULADOR_ROLE(), regulador],
  // Só o controlador liga/desliga o RecoveryLock de uma conta.
  ["RECUPERACAO", await cota.read.RECUPERACAO_ROLE(), controlador.address],
] as const;
for (const [nome, papel, conta] of papeis) {
  const hash = await cota.write.grantRole([papel, conta]);
  await pub.waitForTransactionReceipt({ hash });
  console.log(`  ${nome.padEnd(20)} → ${conta}`);
}

mkdirSync("deployments", { recursive: true });
writeFileSync(
  `deployments/${networkName}.json`,
  JSON.stringify(
    {
      contrato: "CotaGlina",
      versao: 2,
      endereco: cota.address,
      recoveryController: controlador.address,
      blocoInicial: Number(blocoInicial),
      emissor,
      compliance,
      atestador,
      regulador,
      carencia: Number(CARENCIA_DEMO),
      esperaRecuperacao: Number(ESPERA_RECUPERACAO),
      publicadoEm: new Date().toISOString(),
    },
    null,
    2,
  ),
);

const linhasChaves = Object.entries(geradas).map(([nome, valor]) => `      ${nome}=${valor}`).join("\n");
console.log(`
Próximos passos

 1. Vercel → glina-d8 → Settings → Environment Variables (Production). Cole cada linha como uma
    variável e depois faça "Redeploy". As chaves privadas aparecem SÓ aqui: não salve em arquivo
    do projeto e não mande em chat.
      COTA_GLINA_ADDRESS=${cota.address}
      COTA_GLINA_BLOCO_INICIAL=${blocoInicial}
      RECOVERY_CONTROLLER_ADDRESS=${controlador.address}
      RECUPERACAO_ESPERA_SEGUNDOS=${ESPERA_RECUPERACAO}
${linhasChaves}
    (EMISSOR_PRIVATE_KEY e CDP_RPC_URL continuam as mesmas.)
    GUARDIAO_CONFIANCA_DEMO_PRIVATE_KEY só serve para o ensaio do palco; sem ela, a recuperação
    funciona com o kit + a Glina.

 2. CDP Portal → Base Paymaster → Base Testnet (Sepolia) → Configuration → Contract allowlist:
      ${cota.address}  · solicitarResgate
      ${controlador.address}  · configurar, cancelar
    "Criar meu kit" também faz a conta chamar ela mesma (addOwnerAddress), e cada investidor tem um
    endereço, então isso não cabe numa allowlist de endereços fixos. Na rede de teste, o mais simples
    é tirar todos os contratos da allowlist (sem lista, o paymaster patrocina tudo, dentro do limite
    de gasto configurado na mesma página).

 3. O emissor (${emissor}) precisa de ETH de teste: ele paga as aprovações dos guardiões e a troca
    da chave. Faucet: CDP Portal → Onchain Tools → Faucet (Base Sepolia).

 4. Commit de deployments/${networkName}.json (só tem endereços públicos).
`);
