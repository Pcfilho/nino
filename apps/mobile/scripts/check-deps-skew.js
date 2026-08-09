#!/usr/bin/env node
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const DEBITO_CONHECIDO = {
  '@expo/metro-runtime': '56.0.17',
  expo: '56.0.16',
  'expo-build-properties': '56.0.23',
  'expo-constants': '56.0.21',
  'expo-dev-client': '56.0.23',
  'expo-image-picker': '56.0.21',
  'expo-linking': '56.0.15',
  'expo-notifications': '56.0.21',
  'expo-router': '56.2.15',
  'expo-sharing': '56.0.22',
  'expo-splash-screen': '56.0.13',
  'react-native-screens': '4.25.2',
};

function rodarExpoInstallCheck() {
  const cwd = path.join(__dirname, '..');
  try {
    const stdout = execFileSync('npx', ['expo', 'install', '--check', '--json'], {
      cwd,
      encoding: 'utf8',
    });
    return stdout;
  } catch (error) {
    if (typeof error.stdout === 'string' && error.stdout.length > 0) {
      return error.stdout;
    }
    console.error('❌ check-deps-skew: não consegui rodar `expo install --check --json`.');
    console.error(`   ${error.message}`);
    process.exit(1);
  }
}

function extrairJson(stdout) {
  const inicio = stdout.indexOf('{');
  const fim = stdout.lastIndexOf('}');
  return inicio === -1 || fim <= inicio ? null : stdout.slice(inicio, fim + 1);
}

function parseSaida(stdout) {
  const json = extrairJson(stdout);
  if (json !== null) {
    try {
      return JSON.parse(json);
    } catch {
    }
  }
  console.error('❌ check-deps-skew: saída de `expo install --check --json` não é JSON válido.');
  console.error('   O formato pode ter mudado entre versões do expo-cli — confira manualmente:');
  console.error('   npx expo install --check --json');
  console.error(stdout);
  process.exit(1);
}

const stdout = rodarExpoInstallCheck();
const resultado = parseSaida(stdout);
const foraDoSdk = resultado.dependencies ?? [];

const instaladoPorPacote = new Map(foraDoSdk.map((dep) => [dep.packageName, dep]));

const excedentes = foraDoSdk.filter((dep) => DEBITO_CONHECIDO[dep.packageName] !== dep.actualVersion);

const debitoJaPago = Object.entries(DEBITO_CONHECIDO).filter(([nome, versao]) => {
  const atual = instaladoPorPacote.get(nome);
  return !atual || atual.actualVersion !== versao;
});

if (excedentes.length > 0) {
  console.error('❌ Dependência fora da versão do SDK, fora do débito conhecido:');
  excedentes.forEach((dep) => {
    const permitido = DEBITO_CONHECIDO[dep.packageName];
    console.error(
      `   - ${dep.packageName}@${dep.actualVersion} (esperado ${dep.expectedVersionOrRange})` +
        (permitido ? ` — débito registrado era ${permitido}` : ' — não está no débito'),
    );
  });
  console.error('   Instale/alinhe com `npx expo install <pacote>` (nunca `pnpm add`) — é a causa-raiz do P0 #276.');
  console.error('   Se o skew é débito conhecido e intencional (ex.: aguardando #451), registre a versão exata em');
  console.error('   scripts/check-deps-skew.js (DEBITO_CONHECIDO).');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-deps-skew.js:');
  debitoJaPago.forEach(([nome, versao]) => {
    const atual = instaladoPorPacote.get(nome);
    console.error(
      `   - ${nome}: listado com ${versao}, hoje está ${atual ? `em ${atual.actualVersion} (ainda fora do SDK)` : 'alinhado à versão do SDK'}`,
    );
  });
  console.error('   Remova (ou atualize) a entrada em DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

console.log(
  `✅ nenhum skew de dependência novo (${Object.keys(DEBITO_CONHECIDO).length} pacote(s) de débito conhecido, fora da versão do SDK aguardando #451)`,
);
