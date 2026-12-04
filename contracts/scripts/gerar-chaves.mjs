// Gera as chaves novas da publicação v2. Rode no SEU terminal e copie para a Vercel; não salve em
// arquivo do repositório. Cada papel tem a sua chave (compliance ≠ atestador é exigido pelo contrato).
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const papeis = [
  ['COMPLIANCE', 'assina a elegibilidade (KYC) de cada liquidação'],
  ['ATESTADOR', 'assina que o Pix foi conferido'],
  ['GUARDIAO_GLINA', 'guardião "Verificação Glina" da recuperação'],
  ['GUARDIAO_CONFIANCA_DEMO', 'faz o papel da pessoa de confiança na demonstração'],
];
console.log('Chaves novas (só para a rede de teste). Guarde as privadas na Vercel, nunca no repositório.\n');
for (const [nome, uso] of papeis) {
  const chave = generatePrivateKey();
  console.log(`# ${uso}\n${nome}_ADDRESS=${privateKeyToAccount(chave).address}\n${nome}_PRIVATE_KEY=${chave}\n`);
}
