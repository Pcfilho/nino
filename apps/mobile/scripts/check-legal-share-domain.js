#!/usr/bin/env node
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');
const WEB_ORIGIN_FILE = path.join(SRC_ROOT, 'lib', 'webOrigin.ts');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const URL_RE = /https?:\/\/[^\s'"`)]+/g;

function readCanonicalOrigin() {
  const source = readFileSync(WEB_ORIGIN_FILE, 'utf8');
  const match = source.match(/NINO_WEB_ORIGIN\s*=\s*'([^']+)'/);
  if (!match) {
    throw new Error(`Não encontrei NINO_WEB_ORIGIN em ${path.relative(MOBILE_ROOT, WEB_ORIGIN_FILE)}`);
  }
  return match[1];
}

const CANONICAL_HOST = new URL(readCanonicalOrigin()).hostname;

const ALLOWLIST_HOSTS = new Set([
  'localhost',
  'us.i.posthog.com',
  'www.w3.org',
]);

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (!SOURCE_RE.test(entry.name) || TEST_RE.test(entry.name)) return [];
    return [full];
  });
}

function findViolations() {
  const violations = [];
  for (const file of sourceFiles(SRC_ROOT)) {
    const relativo = path.relative(MOBILE_ROOT, file);
    const fonte = readFileSync(file, 'utf8');
    fonte.split('\n').forEach((linha, index) => {
      const matches = linha.match(URL_RE) ?? [];
      for (const url of matches) {
        let host;
        try {
          host = new URL(url).hostname;
        } catch {
          continue;
        }
        if (host === CANONICAL_HOST || ALLOWLIST_HOSTS.has(host)) continue;
        violations.push({ file: relativo, line: index + 1, url });
      }
    });
  }
  return violations;
}

module.exports = { findViolations, CANONICAL_HOST, ALLOWLIST_HOSTS };

if (require.main === module) {
  const violations = findViolations();
  if (violations.length > 0) {
    console.error(
      `❌ URL fora do domínio ${CANONICAL_HOST} encontrada em src/ (CLAUDE.md, #544):`,
    );
    violations.forEach(({ file, line, url }) => console.error(`   - ${file}:${line} — ${url}`));
    console.error(
      `   Se for URL legal ou de compartilhamento, derive de NINO_WEB_ORIGIN (src/lib/webOrigin.ts).`,
    );
    console.error(
      '   Se for host de terceiro legítimo (SDK, doc externa), adicione a ALLOWLIST_HOSTS com o motivo.',
    );
    process.exit(1);
  }
  console.log(`✅ nenhuma URL fora do domínio ${CANONICAL_HOST} em src/`);
}
