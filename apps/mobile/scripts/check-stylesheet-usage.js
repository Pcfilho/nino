#!/usr/bin/env node
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const STYLESHEET_USAGE_RE = /\bStyleSheet\.\w+/g;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

const DEBITO_CONHECIDO = {
  'src/screens/NinoEvolution/components/NinoBondCard.tsx': 1,
  'src/screens/PetProfile/components/PetIdentityCard.tsx': 1,
};

function contarOcorrencias(fonte) {
  let total = 0;
  fonte.split('\n').forEach((linha) => {
    if (COMENTARIO_RE.test(linha)) return;
    const matches = linha.match(STYLESHEET_USAGE_RE);
    if (matches) total += matches.length;
  });
  return total;
}

function achadosDoArquivo(fonte) {
  const achados = [];
  fonte.split('\n').forEach((linha, index) => {
    if (COMENTARIO_RE.test(linha)) return;
    const matches = linha.match(STYLESHEET_USAGE_RE);
    if (matches) matches.forEach((match) => achados.push({ line: index + 1, detalhe: match }));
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
  console.error('❌ StyleSheet fora do débito conhecido (CLAUDE.md regra 1: só runtime/Reanimated):');
  excedentes.forEach(([arquivo, total]) => {
    const permitido = DEBITO_CONHECIDO[arquivo] ?? 0;
    console.error(`   - ${arquivo}: ${total} ocorrência(s), ${permitido} no débito conhecido`);
    achadosPorArquivo[arquivo].forEach(({ line, detalhe }) =>
      console.error(`       ${arquivo}:${line} — ${detalhe}`)
    );
  });
  console.error('   Estilo é NativeWind (className) + cn(). Se o alvo é componente nativo de');
  console.error('   terceiro sem cssInterop (ex.: LinearGradient), registre o débito neste script.');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-stylesheet-usage.js:');
  debitoJaPago.forEach(([arquivo, esperado]) => {
    const real = contagemPorArquivo[arquivo] ?? 0;
    console.error(`   - ${arquivo}: listado com ${esperado}, hoje tem ${real}`);
  });
  console.error('   Atualize (ou remova) a entrada em DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

const totalDebito = Object.values(DEBITO_CONHECIDO).reduce((a, b) => a + b, 0);
console.log(`✅ nenhum StyleSheet novo (${totalDebito} ocorrência(s) de débito conhecido, em ${Object.keys(DEBITO_CONHECIDO).length} arquivo(s), todas StyleSheet.absoluteFill em LinearGradient sem cssInterop)`);
