// Publica o CotaGlina v2 (liquidação atômica atestada + RecoveryLock) e o GlinaRecoveryController
// na Base Sepolia, e configura os papéis.
//
// Uso (nenhuma chave vai para o repositório):
//   npx hardhat keystore set BASE_SEPOLIA_RPC_URL
//   npx hardhat keystore set PUBLICADOR_PRIVATE_KEY
//   node scripts/gerar-chaves.mjs        # gera compliance, atestador e guardiões (anote as chaves)
//   EMISSOR_ADDRESS=0x... COMPLIANCE_ADDRESS=0x... ATESTADOR_ADDRESS=0x... npm run deploy:base-sepolia
//
// - EMISSOR_ADDRESS: chave do servidor (EMISSOR_PRIVATE_KEY na Vercel). Paga as taxas e envia.
// - COMPLIANCE_ADDRESS: assina a elegibilidade (KYC) de cada liquidação.
// - ATESTADOR_ADDRESS: assina que o Pix foi conferido. TEM de ser diferente da de compliance:
//   o contrato recusa as duas assinaturas vindas da mesma chave.
// - RECUPERACAO_ESPERA_SEGUNDOS: espera da recuperação (padrão 120 = demonstração; produto: 259200 = 72 h).
import { network } from "hardhat";
import { writeFileSync, mkdirSync } from "node:fs";
import type { Address } from "viem";

const CARENCIA_DEMO = BigInt(process.env.CARENCIA_SEGUNDOS ?? 120); // texto: 30 dias; demo: 2 min
const VALOR_COTA_CENTAVOS = 1000n; // US$ 10,00 (catálogo fictício D-2)
const ESPERA_RECUPERACAO = BigInt(process.env.RECUPERACAO_ESPERA_SEGUNDOS ?? 120);

const { viem, networkName } = await network.connect();
const [publicador] = await viem.getWalletClients();
const emissor = (process.env.EMISSOR_ADDRESS ?? publicador.account.address) as Address;
const regulador = (process.env.REGULADOR_ADDRESS ?? publicador.account.address) as Address;
const compliance = process.env.COMPLIANCE_ADDRESS as Address | undefined;
const atestador = process.env.ATESTADOR_ADDRESS as Address | undefined;
if (!compliance || !atestador) throw new Error("Defina COMPLIANCE_ADDRESS e ATESTADOR_ADDRESS (gere com: node scripts/gerar-chaves.mjs).");
if (compliance.toLowerCase() === atestador.toLowerCase()) throw new Error("COMPLIANCE_ADDRESS e ATESTADOR_ADDRESS precisam ser chaves diferentes.");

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

console.log(`
Próximos passos

 1. Vercel (Production), depois "Redeploy":
      COTA_GLINA_ADDRESS=${cota.address}
      COTA_GLINA_BLOCO_INICIAL=${blocoInicial}
      RECOVERY_CONTROLLER_ADDRESS=${controlador.address}
      RECUPERACAO_ESPERA_SEGUNDOS=${ESPERA_RECUPERACAO}
      COMPLIANCE_PRIVATE_KEY=<chave de ${compliance}>
      ATESTADOR_PRIVATE_KEY=<chave de ${atestador}>
      GUARDIAO_GLINA_PRIVATE_KEY=<gerada por gerar-chaves.mjs>
      GUARDIAO_CONFIANCA_DEMO_PRIVATE_KEY=<gerada por gerar-chaves.mjs>
    (EMISSOR_PRIVATE_KEY e CDP_RPC_URL continuam os mesmos.)

 2. CDP Paymaster, allowlist (as operações das contas dos investidores):
      ${cota.address}  · solicitarResgate
      ${controlador.address}  · configurar, cancelar
      chamadas da conta para ela mesma · addOwnerPublicKey, addOwnerAddress
    Sem isso, a rede recusa essas operações (o resgate e as telas de proteção mostram o erro).
    Se a allowlist só aceitar endereços fixos, a chamada da conta para ela mesma não tem como entrar
    (cada investidor tem um endereço): na rede de teste, libere por função ou desligue a allowlist.

 3. O emissor (${emissor}) precisa de ETH de teste: ele paga as aprovações dos guardiões e a troca da chave.
`);
