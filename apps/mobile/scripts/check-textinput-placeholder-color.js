#!/usr/bin/env node
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const TEXTINPUT_OPEN_RE = /<TextInput(?=[\s/>])/g;
const PLACEHOLDER_RE = /\bplaceholder\s*=/;
const PLACEHOLDER_COLOR_RE = /\bplaceholderTextColor\s*=/;
const SPREAD_RE = /\{\s*\.\.\.[a-zA-Z_$][\w$]*\s*\}/;

function achadosDoArquivo(fonte) {
  const achados = [];
  let match;
  TEXTINPUT_OPEN_RE.lastIndex = 0;
  while ((match = TEXTINPUT_OPEN_RE.exec(fonte)) !== null) {
    const start = match.index;
    const closeIndex = fonte.indexOf('/>', start);
    if (closeIndex === -1) continue;
    const bloco = fonte.slice(start, closeIndex);

    const temPlaceholderLiteral = PLACEHOLDER_RE.test(bloco);
    const temSpread = SPREAD_RE.test(bloco);
    const temCor = PLACEHOLDER_COLOR_RE.test(bloco);

    if ((temPlaceholderLiteral || temSpread) && !temCor) {
      const line = fonte.slice(0, start).split('\n').length;
      achados.push({
        line,
        motivo: temPlaceholderLiteral
          ? 'placeholder sem placeholderTextColor'
          : '{...props} sem placeholderTextColor fixo (pode carregar placeholder do chamador)',
      });
    }
  }
  return achados;
}

function walk(dir, achadosPorArquivo) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, achadosPorArquivo);
      continue;
    }
    if (!SOURCE_RE.test(entry) || TEST_RE.test(entry)) continue;

    const relativo = path.relative(path.join(__dirname, '..'), full);
    const fonte = readFileSync(full, 'utf8');
    if (!fonte.includes('<TextInput')) continue;

    const achados = achadosDoArquivo(fonte);
    if (achados.length > 0) achadosPorArquivo[relativo] = achados;
  }
}

const achadosPorArquivo = {};
walk(RAIZ, achadosPorArquivo);

const arquivos = Object.keys(achadosPorArquivo);
if (arquivos.length > 0) {
  console.error('❌ TextInput sem placeholderTextColor (placeholder ilegível — contraste medido em #570):');
  arquivos.forEach((arquivo) => {
    achadosPorArquivo[arquivo].forEach(({ line, motivo }) =>
      console.error(`   - ${arquivo}:${line} — ${motivo}`)
    );
  });
  console.error('   Use o token existente colors[\'muted-foreground\'] (@/constants/tokens) — nada de cor nova.');
  process.exit(1);
}

console.log('✅ todo TextInput com placeholder define placeholderTextColor');
