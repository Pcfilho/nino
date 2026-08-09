#!/usr/bin/env node
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZES = [
  path.join(__dirname, '..', 'src', 'screens'),
  path.join(__dirname, '..', 'src', 'components', 'ui'),
  path.join(__dirname, '..', 'src', 'app'),
];
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const LAYOUT_FILE_RE = /(^|[\\/])_layout\.[jt]sx?$/;
const SHEET_FILE_RE = /Sheet\.[jt]sx$/;
const PRESENTATION_RE = /presentation:\s*['"](formSheet|modal|containedModal|pageSheet|transparentModal)['"]/;
const VISIBLE_PROP_RE = /\bvisible\s*[?:,}]/;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

const DEBITO_CONHECIDO = new Set([
  'src/components/ui/BottomSheet.tsx',
]);

const EXCECAO_APROVADA = new Set([
  'src/screens/MedicationCalendar/components/MedicationDoseSheet.tsx',
]);

function walk(dir, achados) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, achados);
      continue;
    }
    if (!SOURCE_RE.test(entry) || TEST_RE.test(entry)) continue;

    const relativo = path.relative(path.join(__dirname, '..'), full);
    const fonte = readFileSync(full, 'utf8');

    if (!LAYOUT_FILE_RE.test(entry)) {
      fonte.split('\n').forEach((linha, index) => {
        if (COMENTARIO_RE.test(linha)) return;
        const match = PRESENTATION_RE.exec(linha);
        if (match) {
          achados.push({
            tipo: 'presentation-dentro-da-tela',
            file: relativo,
            line: index + 1,
            detalhe: `presentation: '${match[1]}'`,
          });
        }
      });
    }

    if (
      SHEET_FILE_RE.test(entry) &&
      VISIBLE_PROP_RE.test(fonte) &&
      !DEBITO_CONHECIDO.has(relativo) &&
      !EXCECAO_APROVADA.has(relativo)
    ) {
      achados.push({
        tipo: 'sheet-com-prop-visible',
        file: relativo,
        line: fonte.split('\n').findIndex((l) => VISIBLE_PROP_RE.test(l)) + 1,
        detalhe: 'componente *Sheet controlado por prop `visible`',
      });
    }
  }
}

const achados = [];
RAIZES.forEach((raiz) => walk(raiz, achados));

const debitoJaConvertido = [...DEBITO_CONHECIDO].filter((arquivo) => {
  const full = path.join(__dirname, '..', arquivo);
  try {
    return !VISIBLE_PROP_RE.test(readFileSync(full, 'utf8'));
  } catch {
    return true;
  }
});

if (achados.length > 0) {
  console.error('❌ Sheet fora do padrão nativo:');
  achados.forEach(({ file, line, detalhe }) => console.error(`   - ${file}:${line} — ${detalhe}`));
  console.error('   Sheet é rota: declare `presentation` só no <Stack.Screen> de `src/app/_layout.tsx` — nunca no');
  console.error('   arquivo da rota nem no componente de tela (#508/#574: a opção chega depois da tela nascer).');
  console.error('   Referências corretas: as entradas share-format/permission-warmup/sign-in/sign-up em _layout.tsx.');
  console.error('   Exceção só existe se estiver escrita em docs/design/navegacao.md.');
  process.exit(1);
}

if (debitoJaConvertido.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-sheet-presentation.js:');
  debitoJaConvertido.forEach((arquivo) => console.error(`   - ${arquivo}`));
  console.error('   Remova a linha de DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

console.log(
  `✅ sheets no padrão nativo (${DEBITO_CONHECIDO.size} in-screen pendente(s) de conversão, 1 exceção aprovada)`,
);
