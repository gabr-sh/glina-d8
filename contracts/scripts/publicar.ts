// Publica o CotaGlina na Base Sepolia e configura os papéis.
//
// Uso (nenhuma chave vai para o repositório):
//   npx hardhat keystore set BASE_SEPOLIA_RPC_URL
//   npx hardhat keystore set PUBLICADOR_PRIVATE_KEY
//   EMISSOR_ADDRESS=0x... npm run deploy:base-sepolia
//
// EMISSOR_ADDRESS é o endereço da chave do servidor (EMISSOR_PRIVATE_KEY na Vercel).
// Se omitido, o próprio publicador recebe os papéis (aceitável só na demo).
import { network } from "hardhat";
import { writeFileSync, mkdirSync } from "node:fs";
import type { Address } from "viem";

const CARENCIA_DEMO = BigInt(process.env.CARENCIA_SEGUNDOS ?? 120); // texto: 30 dias; demo: 2 min
const VALOR_COTA_CENTAVOS = 1000n; // US$ 10,00 (catálogo fictício D-2)

const { viem, networkName } = await network.connect();
const [publicador] = await viem.getWalletClients();
const emissor = (process.env.EMISSOR_ADDRESS ?? publicador.account.address) as Address;
const regulador = (process.env.REGULADOR_ADDRESS ?? publicador.account.address) as Address;

console.log(`Rede: ${networkName} · publicador ${publicador.account.address}`);
const cota = await viem.deployContract("CotaGlina", [publicador.account.address, CARENCIA_DEMO, VALOR_COTA_CENTAVOS]);
console.log(`CotaGlina publicado em ${cota.address}`);

const pub = await viem.getPublicClient();
for (const [papel, conta] of [
  [await cota.read.EMISSOR_ROLE(), emissor],
  [await cota.read.COMPLIANCE_ROLE(), emissor],
  [await cota.read.PRECIFICADOR_ROLE(), emissor],
  [await cota.read.REGULADOR_ROLE(), regulador],
] as const) {
  const hash = await cota.write.grantRole([papel, conta]);
  await pub.waitForTransactionReceipt({ hash });
}
console.log(`Papéis concedidos: emissor/compliance/precificador → ${emissor}; regulador → ${regulador}`);

mkdirSync("deployments", { recursive: true });
writeFileSync(
  `deployments/${networkName}.json`,
  JSON.stringify(
    { contrato: "CotaGlina", endereco: cota.address, emissor, regulador, carencia: Number(CARENCIA_DEMO), publicadoEm: new Date().toISOString() },
    null,
    2,
  ),
);
console.log(`\nPróximos passos:\n 1. Vercel: COTA_GLINA_ADDRESS=${cota.address}\n 2. CDP Paymaster: adicionar ${cota.address} (função solicitarResgate) à allowlist`);
