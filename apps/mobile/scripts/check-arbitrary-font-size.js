#!/usr/bin/env node
// #323: fecha o buraco entre as duas cercas tipográficas que já existem. `spec-type-scale.py`
// impede número fora da escala de ENTRAR nos docs normativos (`docs/design/`); `tokens.js`
// (fontSize, que sobrescreve a escala do Tailwind) impede de SAIR na tela por classe NOMEADA
// (`text-sm`, `text-lg`...). O buraco: valor ARBITRÁRIO `text-[16px]` — Tailwind aceita, nenhuma
// das duas camadas pega, e é exatamente o caminho que um número inventado percorreria de uma spec
// pra um componente sem passar pela escala 28/22/17/15/12 nomeada em src/constants/tokens.js.
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
// Só o utilitário de TAMANHO de fonte (`text-[Npx]`) — é o que a issue #323 nomeia. `leading-[Npx]`
// (line-height arbitrário) é outro buraco, fora do escopo desta cerca.
const ARBITRARY_FONT_SIZE_RE = /text-\[\d+(?:\.\d+)?px\]/g;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

// Débito CONHECIDO — quantas ocorrências cada arquivo tem HOJE, não uma permissão pra crescer.
// Contado por ARQUIVO (não por linha, que se desloca a cada edit alheia): se o número real bater
// com o daqui, a cerca deixa passar; se subir, é violação NOVA e barra o lint; se descer sem
// atualizar a lista, é débito já pago escondido — mesma regra de check-sheet-presentation.js
// (lista que não encolhe deixa de ser débito e vira permissão).
const DEBITO_CONHECIDO = {
  'src/components/ui/NinoGuide.tsx': 1,
};

function contarOcorrencias(fonte) {
  let total = 0;
  fonte.split('\n').forEach((linha) => {
    if (COMENTARIO_RE.test(linha)) return;
    const matches = linha.match(ARBITRARY_FONT_SIZE_RE);
    if (matches) total += matches.length;
  });
  return total;
}

function achadosDoArquivo(fonte) {
  const achados = [];
  fonte.split('\n').forEach((linha, index) => {
    if (COMENTARIO_RE.test(linha)) return;
    const matches = linha.match(ARBITRARY_FONT_SIZE_RE);
    if (matches) {
      matches.forEach((match) => achados.push({ line: index + 1, detalhe: match }));
    }
  });
  return achados;
}

function walk(dir, contagemPorArquivo, achadosPorArquivo) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, contagemPorArquivo, achadosPorArquivo);
      continue;
    }
    if (!SOURCE_RE.test(entry) || TEST_RE.test(entry)) continue;

    const relativo = path.relative(path.join(__dirname, '..'), full);
    const fonte = readFileSync(full, 'utf8');
    const total = contarOcorrencias(fonte);
    if (total > 0) {
      contagemPorArquivo[relativo] = total;
      achadosPorArquivo[relativo] = achadosDoArquivo(fonte);
    }
  }
}

const contagemPorArquivo = {};
const achadosPorArquivo = {};
walk(RAIZ, contagemPorArquivo, achadosPorArquivo);

const excedentes = Object.entries(contagemPorArquivo).filter(
  ([arquivo, total]) => total > (DEBITO_CONHECIDO[arquivo] ?? 0)
);
const debitoJaPago = Object.entries(DEBITO_CONHECIDO).filter(
  ([arquivo, esperado]) => (contagemPorArquivo[arquivo] ?? 0) < esperado
);

if (excedentes.length > 0) {
  console.error('❌ Tamanho de fonte arbitrário (`text-[Npx]`) fora da escala nomeada:');
  excedentes.forEach(([arquivo, total]) => {
    const permitido = DEBITO_CONHECIDO[arquivo] ?? 0;
    console.error(`   - ${arquivo}: ${total} ocorrência(s), ${permitido} no débito conhecido`);
    achadosPorArquivo[arquivo].forEach(({ line, detalhe }) =>
      console.error(`       ${arquivo}:${line} — ${detalhe}`)
    );
  });
  console.error('   Use a escala nomeada de src/constants/tokens.js (text-3xl/2xl/xl/lg/base/sm/xs).');
  console.error('   Exceção exige comentário justificando + aprovação de review.');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-arbitrary-font-size.js:');
  debitoJaPago.forEach(([arquivo, esperado]) => {
    const real = contagemPorArquivo[arquivo] ?? 0;
    console.error(`   - ${arquivo}: listado com ${esperado}, hoje tem ${real}`);
  });
  console.error('   Atualize (ou remova) a entrada em DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

const totalDebito = Object.values(DEBITO_CONHECIDO).reduce((a, b) => a + b, 0);
console.log(`✅ nenhum text-[Npx] novo (${totalDebito} ocorrência(s) de débito conhecido, em ${Object.keys(DEBITO_CONHECIDO).length} arquivo(s))`);
