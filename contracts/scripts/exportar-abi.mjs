// Copia as ABIs compiladas para o app Next (lib/rede/abi.ts e lib/rede/abi-recuperacao.ts).
import { readFileSync, writeFileSync } from "node:fs";

const ler = (caminho) => JSON.parse(readFileSync(caminho, "utf8")).abi;
const cabecalho = "// Gerado por contracts/scripts/exportar-abi.mjs — não edite à mão.\n";

writeFileSync(
  "../lib/rede/abi.ts",
  `${cabecalho}export const COTA_GLINA_ABI = ${JSON.stringify(ler("artifacts/contracts/CotaGlina.sol/CotaGlina.json"), null, 2)} as const;\n`,
);
writeFileSync(
  "../lib/rede/abi-recuperacao.ts",
  `${cabecalho}export const RECOVERY_CONTROLLER_ABI = ${JSON.stringify(
    ler("artifacts/contracts/GlinaRecoveryController.sol/GlinaRecoveryController.json"),
    null,
    2,
  )} as const;\n`,
);
console.log("ABIs exportadas para lib/rede/abi.ts e lib/rede/abi-recuperacao.ts");
