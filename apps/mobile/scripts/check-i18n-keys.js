#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const SRC_DIR = path.join(__dirname, '..', 'src');
const RESOURCES_PATH = path.join(SRC_DIR, 'i18n', 'resources.ts');
const SOURCE_EXT_RE = /\.(ts|tsx)$/;
const TEST_FILE_RE = /\.(test|spec)\.[jt]sx?$/;
const PLURAL_SUFFIXES = ['_zero', '_one', '_two', '_few', '_many', '_other'];

function loadResourcesFromSource(code) {
  const transpiled = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const fakeModule = { exports: {} };
  new Function('module', 'exports', 'require', transpiled)(fakeModule, fakeModule.exports, require);
  return fakeModule.exports.resources;
}

function loadResources(resourcesPath) {
  return loadResourcesFromSource(fs.readFileSync(resourcesPath, 'utf8'));
}

function walkSourceFiles(dir, ignorePaths, found = []) {
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (ignorePaths.has(full)) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkSourceFiles(full, ignorePaths, found);
    } else if (SOURCE_EXT_RE.test(entry) && !TEST_FILE_RE.test(entry)) {
      found.push(full);
    }
  }
  return found;
}

function isTCallExpression(node) {
  if (!ts.isCallExpression(node) || node.arguments.length === 0) return false;
  const callee = node.expression;
  if (ts.isIdentifier(callee) && callee.text === 't') return true;
  if (ts.isPropertyAccessExpression(callee) && callee.name.text === 't') return true;
  return false;
}

function extractTCallsFromSource(code, fileName) {
  const sourceFile = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const calls = [];

  function visit(node) {
    if (isTCallExpression(node)) {
      const arg = node.arguments[0];
      const line = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
        calls.push({ key: arg.text, dynamic: false, line });
      } else if (ts.isTemplateExpression(arg)) {
        calls.push({ key: arg.head.text, dynamic: true, line });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return calls;
}

function extractTCalls(filePath) {
  return extractTCallsFromSource(fs.readFileSync(filePath, 'utf8'), filePath);
}

function getAtPath(tree, keyPath) {
  let node = tree;
  for (const part of keyPath.split('.')) {
    if (node == null || typeof node !== 'object' || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

function isKeyMissingInLocale(translationTree, key) {
  const node = getAtPath(translationTree, key);
  if (typeof node === 'string' || Array.isArray(node)) return false;
  const lastDot = key.lastIndexOf('.');
  const leaf = lastDot === -1 ? key : key.slice(lastDot + 1);
  const parent = lastDot === -1 ? translationTree : getAtPath(translationTree, key.slice(0, lastDot));
  if (parent && typeof parent === 'object') {
    if (PLURAL_SUFFIXES.some((suffix) => typeof parent[`${leaf}${suffix}`] === 'string')) return false;
  }
  return true;
}

function isPrefixMissingInLocale(translationTree, prefix) {
  if (!prefix) return false;
  const node = getAtPath(translationTree, prefix.replace(/\.$/, ''));
  return !(node && typeof node === 'object' && Object.keys(node).length > 0);
}

function findMissingInCalls(calls, resources, file) {
  const locales = Object.keys(resources);
  const missing = [];
  for (const call of calls) {
    const key = call.dynamic ? call.key.replace(/\.$/, '') : call.key;
    if (call.dynamic && key === '') continue;
    const missingLocales = locales.filter((locale) => {
      const tree = resources[locale].translation;
      return call.dynamic ? isPrefixMissingInLocale(tree, key) : isKeyMissingInLocale(tree, key);
    });
    if (missingLocales.length > 0) {
      missing.push({ file, line: call.line, key: call.dynamic ? `${key}.*` : key, locales: missingLocales });
    }
  }
  return missing;
}

function findMissingKeys({ srcDir = SRC_DIR, resourcesPath = RESOURCES_PATH } = {}) {
  const resources = loadResources(resourcesPath);
  const files = walkSourceFiles(srcDir, new Set([resourcesPath, path.dirname(resourcesPath)]));
  const missing = [];
  for (const file of files) {
    missing.push(...findMissingInCalls(extractTCalls(file), resources, path.relative(process.cwd(), file)));
  }
  return missing;
}

module.exports = {
  findMissingKeys,
  findMissingInCalls,
  extractTCallsFromSource,
  extractTCalls,
  loadResourcesFromSource,
  loadResources,
  isKeyMissingInLocale,
  isPrefixMissingInLocale,
};

if (require.main === module) {
  const missing = findMissingKeys();
  if (missing.length > 0) {
    console.error(`❌ ${missing.length} chave(s) t() sem tradução em src/i18n/resources.ts:`);
    missing.forEach(({ file, line, key, locales }) => {
      console.error(`   - ${file}:${line} — "${key}" (faltando: ${locales.join(', ')})`);
    });
    process.exit(1);
  }
  console.log('✅ todas as chaves t() resolvem em resources.ts');
}
