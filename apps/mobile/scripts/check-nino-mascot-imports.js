#!/usr/bin/env node
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;

const REFERENCIA_RE = /(?:import|export)\s+(?:type\s+)?\{[^}]*\bNinoMascot\b[^}]*\}\s*from\s*['"]([^'"]+)['"]/;
const REFERENCIA_RE_GLOBAL = new RegExp(REFERENCIA_RE.source, 'g');

const ESPECIFICADOR_DIRETO_RE = /\/NinoMascot$/;

const PERMITIDO_PELO_CANON = new Set([
  'src/components/ui/NinoGuide.tsx',
  'src/screens/NinoEvolution/components/NinoBondCard.tsx',
  'src/components/ui/Avatar.tsx',
  'src/screens/Capture/components/SingleReveal.tsx',
]);

const DEBITO_CONHECIDO = new Set([
  'src/components/ui/EmptyState.tsx',
]);

function arquivosDeProducao(dir, encontrados = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      arquivosDeProducao(full, encontrados);
      continue;
    }
    if (!SOURCE_RE.test(entry.name) || TEST_RE.test(entry.name)) continue;
    encontrados.push(full);
  }
  return encontrados;
}

function semComentarios(fonte) {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function especificadoresDoMascote(full) {
  const fonte = semComentarios(readFileSync(full, 'utf8'));
  return [...fonte.matchAll(REFERENCIA_RE_GLOBAL)].map(([, especificador]) => especificador);
}

function importaMascote(full) {
  return especificadoresDoMascote(full).length > 0;
}

const relativo = (full) => path.relative(path.join(__dirname, '..'), full);

const arquivosQueImportam = arquivosDeProducao(SRC).filter(importaMascote);

const naoAutorizados = arquivosQueImportam
  .map(relativo)
  .filter((file) => !PERMITIDO_PELO_CANON.has(file) && !DEBITO_CONHECIDO.has(file));

const porBarrel = arquivosQueImportam.flatMap((full) =>
  especificadoresDoMascote(full)
    .filter((especificador) => !ESPECIFICADOR_DIRETO_RE.test(especificador))
    .map((especificador) => ({ file: relativo(full), especificador })),
);

const listadoSemImportar = [...PERMITIDO_PELO_CANON, ...DEBITO_CONHECIDO].filter((file) => {
  try {
    return !importaMascote(path.join(__dirname, '..', file));
  } catch {
    return true;
  }
});

if (naoAutorizados.length > 0) {
  console.error('❌ NinoMascot importado direto fora da lista do canon:');
  naoAutorizados.forEach((file) => console.error(`   - ${file}`));
  console.error('   Se a tela PEDE, EXPLICA, ESPERA ou LAMENTA, ela tem fala: use <NinoGuide message={t(...)} />');
  console.error('   de @/components/ui (variant "inline" 88pt ou "stage" 160pt) — não NinoMascot + <Text>.');
  console.error('   Se não há fala (hero, avatar, peek do reveal), o uso pode ser legítimo: acrescente o arquivo a');
  console.error('   PERMITIDO_PELO_CANON em scripts/check-nino-mascot-imports.js CITANDO a linha do canon que');
  console.error('   autoriza. Sem fonte no canon, a entrada certa é DEBITO_CONHECIDO, com issue.');
  console.error('   Canon: docs/design/components/nino-guide.md §1, §5 N2, §6 e §7.1.');
  process.exit(1);
}

if (listadoSemImportar.length > 0) {
  console.error('❌ Entrada listada em check-nino-mascot-imports.js que já não importa NinoMascot:');
  listadoSemImportar.forEach((file) => console.error(`   - ${file}`));
  console.error('   Remova a linha: lista que não encolhe deixa de ser débito e vira permissão, e permissão');
  console.error('   que sobrevive ao seu motivo vira precedente para o próximo mascote-selo.');
  process.exit(1);
}

if (porBarrel.length > 0) {
  console.error('❌ NinoMascot importado por barrel, não pelo caminho do próprio arquivo:');
  porBarrel.forEach(({ file, especificador }) => console.error(`   - ${file} → '${especificador}'`));
  console.error("   Use '@/components/ui/NinoMascot' (ou './NinoMascot' entre irmãos). Barrel arrasta tudo o");
  console.error('   que ele exporta: pelo de screens/Onboarding/components isso era AuthProvider → @clerk/expo,');
  console.error('   que abre um MessagePort que nunca fecha e trava o worker do Jest (review #180).');
  console.error('   O motivo completo está no topo de src/components/ui/NinoMascot.tsx.');
  process.exit(1);
}

console.log(
  `✅ NinoMascot só onde o canon permite e só por caminho direto (${PERMITIDO_PELO_CANON.size} legítimos, ${DEBITO_CONHECIDO.size} em débito declarado)`,
);
