// Copia a ABI compilada do CotaGlina para o app Next (lib/rede/abi.ts).
import { readFileSync, writeFileSync } from "node:fs";

const artefato = JSON.parse(readFileSync("artifacts/contracts/CotaGlina.sol/CotaGlina.json", "utf8"));
const saida = `// Gerado por contracts/scripts/exportar-abi.mjs — não edite à mão.\nexport const COTA_GLINA_ABI = ${JSON.stringify(artefato.abi, null, 2)} as const;\n`;
writeFileSync("../lib/rede/abi.ts", saida);
console.log("ABI exportada para lib/rede/abi.ts");
