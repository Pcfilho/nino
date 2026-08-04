#!/usr/bin/env node
// #544: o app apontou telas de LEGAL e de COMPARTILHAMENTO pro domínio de OUTRA EMPRESA
// (`nino.app`) por SEMANAS, em duas telas — incluindo o consent LGPD (`src/lib/consent.ts`) e o
// paywall (`src/screens/Paywall/index.tsx`). Nada quebrou porque nenhuma cerca vigiava o HOST de
// uma URL hardcoded; cada tela tinha sua própria string solta, e jest/typecheck/lint não sabem
// que um domínio "parece certo" mas pertence a alguém mais.
//
// Esta cerca varre `src/` (código de produção, não teste) por literais `http(s)://` e falha se o
// HOST não for o nosso (`NINO_WEB_ORIGIN`, `src/lib/webOrigin.ts`) nem estiver na allowlist
// fechada abaixo. Não é permissão pra qualquer host novo — é a lista do que JÁ vive no bundle
// hoje, com dono e motivo; host novo fora dela é falha, não "esqueceram de listar".
//
// Não varre `apps/web`: lá o link pro EULA da Apple já tem teste próprio
// (`apps/web/tests/legal-pages.test.mjs`) e o domínio publicado É o nosso.
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');
const WEB_ORIGIN_FILE = path.join(SRC_ROOT, 'lib', 'webOrigin.ts');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const URL_RE = /https?:\/\/[^\s'"`)]+/g;

// Lê o valor de `NINO_WEB_ORIGIN` do próprio `webOrigin.ts` (fonte única) em vez de duplicar o
// literal aqui — script roda com `node` puro (sem transpilar TS), então extrai por regex, não
// por `require`.
function readCanonicalOrigin() {
  const source = readFileSync(WEB_ORIGIN_FILE, 'utf8');
  const match = source.match(/NINO_WEB_ORIGIN\s*=\s*'([^']+)'/);
  if (!match) {
    throw new Error(`Não encontrei NINO_WEB_ORIGIN em ${path.relative(MOBILE_ROOT, WEB_ORIGIN_FILE)}`);
  }
  return match[1];
}

const CANONICAL_HOST = new URL(readCanonicalOrigin()).hostname;

// Hosts de terceiros LEGÍTIMOS já hardcoded no bundle mobile hoje, fora de `eas.json` (que tem
// sua própria cerca de valor-de-segredo em `check-public-env-no-secret.js`). Cada entrada existe
// porque uma varredura completa do repo achou exatamente este host nesta finalidade — não é uma
// lista de conveniência.
const ALLOWLIST_HOSTS = new Set([
  'localhost', // API_ORIGIN de dev (src/lib/api.ts, useGeneration/useRating/useSetRating)
  'us.i.posthog.com', // host do SDK PostHog (src/lib/analytics.ts) — não é URL legal nem de share
  'www.w3.org', // referência de doc no comentário da fórmula WCAG (src/lib/contrast.ts)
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
          continue; // não parseou como URL válida — não é o que esta cerca vigia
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
