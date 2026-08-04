#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const RESOURCES_PATH = path.join(__dirname, '..', 'src', 'i18n', 'resources.ts');
const FORBIDDEN_DASH_RE = /[—–]/g;
const NUMERIC_TOKEN_LEFT_RE = /(?:\d+|\{\{[\w.]+\}\})$/;
const NUMERIC_TOKEN_RIGHT_RE = /^(?:\d+|\{\{[\w.]+\}\})/;
const NUMERIC_PLACEHOLDER_RE =
  /^(?:min|max|count|amount|weight|seconds|days|weeks|months|years|age|value|total)(?:[A-Z_].*)?$/;

function isNumericToken(token) {
  if (!token) return false;
  if (/^\d+$/.test(token)) return true;
  const placeholder = token.match(/^\{\{([\w.]+)\}\}$/)?.[1];
  const leaf = placeholder?.split('.').at(-1);
  return Boolean(leaf && NUMERIC_PLACEHOLDER_RE.test(leaf));
}

function findForbiddenDashes(source) {
  return source.split('\n').flatMap((text, index) => {
    const matches = [...text.matchAll(FORBIDDEN_DASH_RE)].filter((match) => {
      const dashIndex = match.index;
      const left = text.slice(0, dashIndex);
      const right = text.slice(dashIndex + 1);
      const leftToken = left.match(NUMERIC_TOKEN_LEFT_RE)?.[0];
      const rightToken = right.match(NUMERIC_TOKEN_RIGHT_RE)?.[0];
      const isNumericInterval =
        match[0] === '–' && isNumericToken(leftToken) && isNumericToken(rightToken);
      return !isNumericInterval;
    });
    return matches.map((match) => ({ line: index + 1, column: match.index + 1, text }));
  });
}

module.exports = { findForbiddenDashes };

if (require.main === module) {
  const violations = findForbiddenDashes(fs.readFileSync(RESOURCES_PATH, 'utf8'));
  if (violations.length > 0) {
    console.error('❌ resources.ts contém travessão proibido pela voz do Nino:');
    violations.forEach(({ line, column, text }) => {
      console.error(`   ${line}:${column} ${text.trim()}`);
    });
    process.exit(1);
  }
  console.log('✅ resources.ts sem travessão retórico');
}
