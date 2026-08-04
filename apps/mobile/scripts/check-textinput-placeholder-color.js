#!/usr/bin/env node
// Sem `placeholderTextColor`, quem escolhe a cor do placeholder é o UIKit
// (`RCTUITextField.mm`: sem o atributo, cai no `UIColor.placeholderText` dinâmico) — e essa cor
// mede 1,73:1 sobre o `bg-card` branco em light e 1,05:1 em dark (a própria cor do fundo). O
// mínimo WCAG 2.2 pra texto é 4,5:1 (#570, medido no TestFlight build 20: "não consigo ler o
// placeholder"). A cerca cobre dois formatos: um `TextInput` com `placeholder` literal e sem
// `placeholderTextColor` no mesmo bloco de atributos; e um `TextInput` que espalha `{...props}`
// (o padrão dos wrappers `Input` de DietPlan/MedicationCalendar/VaccinationWallet/MedicalHistory,
// onde o `placeholder` chega pelo chamador e não aparece literalmente no bloco) sem um
// `placeholderTextColor` FIXO ao lado do spread — sem isso não há como provar que todo chamador
// presente e futuro vai passar a cor.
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
    // Todo `<TextInput` no repo é self-closing (`/>`), nunca `</TextInput>` — ver
    // check-textinput-placeholder-color.js na revisão que introduziu esta cerca.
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
