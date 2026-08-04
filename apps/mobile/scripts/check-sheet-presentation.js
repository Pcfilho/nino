#!/usr/bin/env node
// Sheet é ROTA com `presentation: 'formSheet'` declarada FORA do componente de tela — só no
// <Stack.Screen> do `_layout.tsx`. Esta cerca guarda as duas metades da regra, e cada metade
// nasceu de um defeito medido no device:
//
// A) `presentation` dentro do RENDER de um componente de rota/tela não pega (#508). A tela nasce
//    como card de tela cheia e boa parte do conteúdo fica FORA do alcance do toque — foi assim que
//    o corredor de compartilhar/salvar ficou inerte com o jest verde (#508) e depois
//    `permission-warmup`/`sign-in`/`sign-up` repetiram o mesmo defeito dentro de `src/app/`, fora
//    do alcance desta cerca até o #574 (a mensagem de erro chegou a citar `permission-warmup.tsx`
//    como referência do padrão CORRETO — o próprio buraco, documentado). `presentation` decide
//    como a tela NASCE no navegador nativo; declarada de dentro, chega depois do nascimento.
// B) Componente `*Sheet` controlado por prop `visible` é View fantasiada de sheet: tem o look, não
//    tem detente, grabber, arrastar-pra-fechar, safe area nem o material do sistema. O app tinha
//    CINCO dessas, e é por isso que cada tela mostrava um formato diferente.
//
// A metade (B) só é verificável por nome+forma porque não há nada no JS que distinga um sheet
// nativo de uma View — o efeito mora na camada nativa.
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

// Três raízes: sheet fantasiado nasce na tela dona, no diretório de UI compartilhada, e
// `presentation` fora do lugar nasce nas rotas do Expo Router (#574 — `src/app/` ficava de fora,
// e foi lá que `permission-warmup`/`sign-in`/`sign-up` declaravam em render sem a cerca notar).
const RAIZES = [
  path.join(__dirname, '..', 'src', 'screens'),
  path.join(__dirname, '..', 'src', 'components', 'ui'),
  path.join(__dirname, '..', 'src', 'app'),
];
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
// `_layout.tsx` (raiz ou aninhado em grupo de rota) é o único lugar onde `presentation` mora
// LEGITIMAMENTE — é o próprio <Stack.Screen> da receita. Sem esta exclusão, varrer `src/app/`
// reprovaria o arquivo que É o padrão correto.
const LAYOUT_FILE_RE = /(^|[\\/])_layout\.[jt]sx?$/;
const SHEET_FILE_RE = /Sheet\.[jt]sx$/;
const PRESENTATION_RE = /presentation:\s*['"](formSheet|modal|containedModal|pageSheet|transparentModal)['"]/;
const VISIBLE_PROP_RE = /\bvisible\s*[?:,}]/;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

// Sheets in-screen que JÁ EXISTEM e ainda não foram convertidos. A lista é o débito, não a
// permissão: cada conversão apaga uma linha daqui. Ela existe para a cerca valer HOJE contra
// sheet NOVO — travar o lint de todo mundo até a última conversão seria o mesmo erro que mantém
// `deps:check` fora do lint (CLAUDE.md, regra 10).
const DEBITO_CONHECIDO = new Set([
  // A primitiva sobre a qual a família fantasiada foi construída. Ela não vira rota: ela DEIXA DE
  // EXISTIR quando a última conversão desta lista acontecer.
  'src/components/ui/BottomSheet.tsx',
]);

// Exceção APROVADA, não débito: `docs/design/navegacao.md:139` classifica o sheet de dose (#380)
// como balde 3 pela exceção do §4.2 — overlay global, sem rota, porque ele nasce de notificação
// inclusive em cold start, quando não há stack para empilhar. Converter isto mexe numa decisão do
// dono do produto e exige a conversa antes.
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

    // `_layout.tsx` é onde `presentation` DEVE morar — pular aqui não é ponto cego, é a própria
    // definição da regra. Sem isto a cerca reprovaria `SHEET_SCREEN_OPTIONS` e todo
    // `<Stack.Screen options={{ presentation: ... }}>` do layout, que é o padrão que a regra pede.
    if (!LAYOUT_FILE_RE.test(entry)) {
      fonte.split('\n').forEach((linha, index) => {
        // Comentário que CITA a regra não é violação da regra. Sem esta linha a cerca punia quem
        // documentava a decisão — e o efeito medido foi o pior possível: um autor reescreveu um
        // comentário correto para calar um falso positivo meu.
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
    return true; // arquivo sumiu = convertido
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
