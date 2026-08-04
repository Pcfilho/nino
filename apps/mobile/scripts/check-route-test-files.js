#!/usr/bin/env node
// Guarda de regressão do #234 (B1, Lupa): um *.test.tsx dentro de src/app/ é tratado como ROTA
// pelo Expo Router (require.context não filtra testes) — o arquivo entra no bundle de runtime,
// arrasta @testing-library/react-native pro app de produção e derruba o boot (Metro 500,
// invisível pra jest/typecheck). Testes de arquivos de rota vivem em src/__tests__/, importando
// a rota pelo alias @/app/... (padrão de app-index.test.tsx).
const { readdirSync, statSync } = require('node:fs');
const path = require('node:path');

const APP_DIR = path.join(__dirname, '..', 'src', 'app');
const TEST_FILE_RE = /\.(test|spec)\.[jt]sx?$/;

function walk(dir, found) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, found);
    else if (TEST_FILE_RE.test(entry)) found.push(path.relative(process.cwd(), full));
  }
}

const found = [];
walk(APP_DIR, found);

if (found.length > 0) {
  console.error('❌ Arquivo(s) de teste dentro de src/app/ — o Expo Router os empacota como rota:');
  found.forEach((file) => console.error(`   - ${file}`));
  console.error('   Mova para src/__tests__/, importando a rota pelo alias @/app/... (padrão de app-index.test.tsx).');
  process.exit(1);
}

console.log('✅ nenhum arquivo de teste dentro de src/app/');
