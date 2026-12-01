#!/usr/bin/env node
// Linter anti-jargão: reprova o build se um texto visível das telas de compra e resgate usar
// termo técnico. Lê o código com o compilador do TypeScript e inspeciona apenas o que vira texto
// na tela (JSX e strings), ignorando o que está dentro de <CamadaTecnica> / <LinhaTecnica>,
// comentários, imports, classes CSS e chamadas de API.
//
// Uso: node scripts/linter-jargao.mjs

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const RAIZ = path.resolve(import.meta.dirname, '..');
const ALVOS = ['components/jornada', 'app/app', 'app/abrir-no-safari', 'app/recibo', 'components/Lina.tsx'];

// Mesma lista de lib/jargao.ts (duplicada para o script rodar sem compilar TypeScript).
const fonte = readFileSync(path.join(RAIZ, 'lib/jargao.ts'), 'utf8');
const TERMOS = [...fonte.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]).filter((t) => t !== '0x');

const ATRIBUTOS_IGNORADOS = new Set(['className', 'href', 'src', 'key', 'data-testid', 'inputMode', 'rel', 'target', 'type', 'id', 'role', 'pose']);
const COMPONENTES_TECNICOS = new Set(['CamadaTecnica', 'LinhaTecnica']);
// Valores que são identificadores internos, não texto de tela.
const PROPRIEDADES_DE_CODIGO = new Set(['tipo', 'estado', 'codigo', 'method', 'cache', 'credencialId']);

function arquivos(alvo) {
  const p = path.join(RAIZ, alvo);
  if (!statSync(p, { throwIfNoEntry: false })) return [];
  if (statSync(p).isFile()) return [p];
  return readdirSync(p, { recursive: true })
    .map((f) => path.join(p, String(f)))
    .filter((f) => /\.tsx?$/.test(f));
}

function dentroDeTecnico(no) {
  for (let n = no.parent; n; n = n.parent) {
    if ((ts.isJsxElement(n) && COMPONENTES_TECNICOS.has(n.openingElement.tagName.getText())) || (ts.isJsxSelfClosingElement(n) && COMPONENTES_TECNICOS.has(n.tagName.getText()))) return true;
    if (ts.isJsxAttribute(n) && ATRIBUTOS_IGNORADOS.has(n.name.getText())) return true;
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return true;
    if (ts.isCallExpression(n)) {
      const chamada = n.expression.getText();
      if (/fetch|postar|import|replace|getItem|setItem|removeItem|test|match|split|startsWith|toLocale|padStart|querySelector|router\./.test(chamada)) return true;
    }
    if (ts.isElementAccessExpression(n) || ts.isPropertyAccessExpression(n)) return true;
    if (ts.isPropertyAssignment(n) && PROPRIEDADES_DE_CODIGO.has(n.name.getText())) return true;
    if (ts.isTemplateExpression(n) && n.parent && ts.isJsxAttribute(n.parent.parent ?? n.parent)) return true;
    if (ts.isBinaryExpression(n) && /===|!==/.test(n.operatorToken.getText())) return true;
    if (ts.isCaseClause(n) || ts.isTypeNode?.(n) || ts.isLiteralTypeNode(n) || ts.isTypeAliasDeclaration(n)) return true;
  }
  return false;
}

const problemas = [];
for (const arquivo of ALVOS.flatMap(arquivos)) {
  const texto = readFileSync(arquivo, 'utf8');
  const sf = ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visitar = (no) => {
    let conteudo = null;
    if (ts.isJsxText(no)) conteudo = no.getText();
    else if (ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no)) conteudo = no.text;
    else if (ts.isTemplateHead(no) || ts.isTemplateMiddle(no) || ts.isTemplateTail(no)) conteudo = no.text;
    if (conteudo && conteudo.trim() && !dentroDeTecnico(no)) {
      const baixo = conteudo.toLowerCase();
      for (const termo of TERMOS) {
        const re = new RegExp(`(^|[^a-zà-ú])${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
        if (re.test(baixo)) {
          const { line } = sf.getLineAndCharacterOfPosition(no.getStart());
          problemas.push(`${path.relative(RAIZ, arquivo)}:${line + 1}  "${termo}" em: ${conteudo.trim().slice(0, 80)}`);
        }
      }
    }
    ts.forEachChild(no, visitar);
  };
  visitar(sf);
}

if (problemas.length) {
  console.error(`✗ Linter anti-jargão: ${problemas.length} termo(s) técnico(s) em texto visível:\n`);
  for (const p of problemas) console.error('  ' + p);
  console.error('\nMova o texto para <CamadaTecnica> ou reescreva em linguagem comum.');
  process.exit(1);
}
console.log(`✓ Linter anti-jargão: nenhum termo técnico nas telas do investidor (${TERMOS.length} termos verificados).`);
