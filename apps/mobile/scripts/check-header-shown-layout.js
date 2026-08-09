#!/usr/bin/env node
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const LAYOUT_RE = /_layout\.[jt]sx?$/;
const HEADER_SHOWN_RE = /\bheaderShown\s*[:,}]/;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

const DEBITO_CONHECIDO = new Map([]);

function walk(dir, achados) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, achados);
      continue;
    }
    if (!SOURCE_RE.test(entry) || TEST_RE.test(entry) || LAYOUT_RE.test(entry)) continue;

    const relativo = path.relative(path.join(__dirname, '..'), full);
    if (DEBITO_CONHECIDO.has(relativo)) continue;

    const fonte = readFileSync(full, 'utf8');
    fonte.split('\n').forEach((linha, index) => {
      if (COMENTARIO_RE.test(linha)) return;
      if (HEADER_SHOWN_RE.test(linha)) {
        achados.push({ file: relativo, line: index + 1, trecho: linha.trim() });
      }
    });
  }
}

const achados = [];
walk(RAIZ, achados);

const debitoJaPago = [...DEBITO_CONHECIDO.keys()].filter((arquivo) => {
  const full = path.join(__dirname, '..', arquivo);
  try {
    const fonte = readFileSync(full, 'utf8');
    return !fonte.split('\n').some((linha) => !COMENTARIO_RE.test(linha) && HEADER_SHOWN_RE.test(linha));
  } catch {
    return true;
  }
});

if (achados.length > 0) {
  console.error('❌ headerShown fora do _layout:');
  achados.forEach(({ file, line, trecho }) => console.error(`   - ${file}:${line} — ${trecho}`));
  console.error('   headerShown é do _layout (docs/design/navegacao.md §2.1, regra derivada 3).');
  console.error('   Declare a opção no <Stack.Screen name="..."> do arquivo _layout.tsx da rota.');
  console.error('   Exceção só existe como débito nomeado neste script, com o motivo escrito.');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-header-shown-layout.js:');
  debitoJaPago.forEach((arquivo) => console.error(`   - ${arquivo}`));
  console.error('   Remova a linha de DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

console.log(`✅ headerShown só em _layout (${DEBITO_CONHECIDO.size} débito(s) nomeado(s) pendente(s))`);
