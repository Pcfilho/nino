#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const EAS_JSON_PATH = path.join(MOBILE_ROOT, 'eas.json');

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
