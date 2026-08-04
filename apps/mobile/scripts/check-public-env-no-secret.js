#!/usr/bin/env node
// CLAUDE.md regra 7: segredo NUNCA com prefixo EXPO_PUBLIC_ — ele é inlinado no bundle e vai pro
// aparelho de QUALQUER pessoa, não só do time. A #403 mediu o caso concreto que motiva esta
// cerca: o PostHog tem DUAS chaves de formato parecido — a de PROJETO (`phc_...`, ingestão
// write-only, desenhada pra cliente, pode ser pública) e a PESSOAL (`phx_...`, concede API de
// administração da conta e NUNCA pode ir pro bundle). Trocar uma pela outra por engano não
// quebra nenhum teste funcional (o SDK aceita as duas) — só um scanner que conhece o FORMATO do
// valor pega isso antes de virar build.
//
// Esta cerca varre os arquivos onde valor de env REAL (não placeholder) fica commitado —
// `eas.json` é o único hoje (CLAUDE.md regra 7 + convenção já em uso: SENTRY_DSN, RC_IOS,
// CLERK_PUBLISHABLE_KEY já vivem ali como valor literal, todos client-safe por design) — e
// falha se algum campo `EXPO_PUBLIC_*` tiver um valor que bate o FORMATO de um segredo conhecido
// deste repo (ver apps/api/src/config/env.ts para a lista de segredos server-only).
const fs = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const EAS_JSON_PATH = path.join(MOBILE_ROOT, 'eas.json');

// Cada entrada é [nome do segredo real, regex do FORMATO do valor]. Formato, não nome de
// variável — o nome muda entre client/server (POSTHOG_KEY vs POSTHOG_API_KEY) e um scanner por
// nome não pegaria a troca; o valor não muda de forma independente de onde ele é colado.
const KNOWN_SECRET_VALUE_PATTERNS = [
  ['PostHog personal API key (admin da conta — a de cliente é phc_)', /^phx_/],
  ['Clerk secret key (a publishable é pk_)', /^sk_(test|live)_/],
  ['Anthropic API key', /^sk-ant-/],
  ['Sentry auth token', /^sntrys_/],
  ['Google/Gemini API key', /^AIza[0-9A-Za-z_-]{35}$/],
];

function findSecretValueViolations(envObject, sourceLabel) {
  const violations = [];
  for (const [key, value] of Object.entries(envObject ?? {})) {
    if (!key.startsWith('EXPO_PUBLIC_') || typeof value !== 'string') continue;
    for (const [secretName, pattern] of KNOWN_SECRET_VALUE_PATTERNS) {
      if (pattern.test(value)) {
        violations.push(`${sourceLabel}: ${key} contém valor no formato de "${secretName}"`);
      }
    }
  }
  return violations;
}

function collectEasJsonViolations() {
  const eas = JSON.parse(fs.readFileSync(EAS_JSON_PATH, 'utf8'));
  const violations = [];
  for (const [profile, config] of Object.entries(eas.build ?? {})) {
    violations.push(...findSecretValueViolations(config.env, `eas.json build.${profile}.env`));
  }
  return violations;
}

module.exports = { findSecretValueViolations, collectEasJsonViolations, KNOWN_SECRET_VALUE_PATTERNS };

if (require.main === module) {
  const violations = collectEasJsonViolations();
  if (violations.length > 0) {
    console.error('❌ env EXPO_PUBLIC_* com valor no formato de segredo conhecido (CLAUDE.md regra 7):');
    violations.forEach((line) => console.error(`   ${line}`));
    process.exit(1);
  }
  console.log('✅ nenhum EXPO_PUBLIC_* com valor no formato de segredo conhecido');
}
