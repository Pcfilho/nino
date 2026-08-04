#!/usr/bin/env node
// Post-mortem do P0 #276: um crash DYLD em device nasceu de uma dependência instalada com
// `pnpm add` (última versão do npm) em vez de `npx expo install` (versão pinada pelo SDK). O skew
// era INVISÍVEL para jest, typecheck e lint — só explodiu no aparelho. `expo install --check` já
// existe (`pnpm mobile deps:check`) e teria pego o #276 semanas antes, mas ligá-lo cru no `lint`
// deixaria o lint vermelho para todo mundo agora: hoje já há pacotes fora da versão do SDK, e
// alinhá-los mexe em dependência NATIVA — exige build real em device, é a #451 (marcada
// manual-paulo), não esta cerca.
//
// Por isso esta cerca não propaga o código de saída do `expo install --check` — ela INTERPRETA a
// lista. Débito de HOJE (nomeado, com a versão instalada exata) passa; qualquer coisa fora dessa
// lista — pacote novo, ou pacote conhecido que mudou de versão (ex.: alguém rodou `pnpm add` nele
// de novo) — falha. Mesma lei de check-sheet-presentation.js / check-stylesheet-usage.js: lista que
// não encolhe sem atualização deixa de ser débito e vira permissão, então débito já pago (pacote
// alinhado à versão do SDK) e ainda listado aqui TAMBÉM falha.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

// Cada entrada é a versão INSTALADA no momento em que o débito foi registrado — não a versão
// esperada pelo SDK (essa o `expo install --check` já informa e muda a cada bump de SDK). Fixar a
// versão instalada é o que torna a lista sensível a qualquer novo `pnpm add`/`expo install` nesses
// pacotes: se a versão mudar pra qualquer lado, a entrada para de bater e a cerca fala.
const DEBITO_CONHECIDO = {
  '@expo/metro-runtime': '56.0.17',
  expo: '56.0.16',
  'expo-build-properties': '56.0.23',
  'expo-constants': '56.0.21',
  'expo-dev-client': '56.0.23',
  'expo-image-picker': '56.0.21',
  'expo-linking': '56.0.15',
  'expo-notifications': '56.0.21',
  'expo-router': '56.2.15',
  'expo-sharing': '56.0.22',
  'expo-splash-screen': '56.0.13',
  'react-native-screens': '4.25.2',
};

function rodarExpoInstallCheck() {
  const cwd = path.join(__dirname, '..');
  try {
    // Árvore alinhada: sai 0, stdout é o JSON de sucesso.
    const stdout = execFileSync('npx', ['expo', 'install', '--check', '--json'], {
      cwd,
      encoding: 'utf8',
    });
    return stdout;
  } catch (error) {
    // `expo install --check` sai != 0 sempre que encontra QUALQUER pacote fora da versão do SDK —
    // por isso não podemos propagar `error.status`. O que importa é o JSON em stdout.
    if (typeof error.stdout === 'string' && error.stdout.length > 0) {
      return error.stdout;
    }
    console.error('❌ check-deps-skew: não consegui rodar `expo install --check --json`.');
    console.error(`   ${error.message}`);
    process.exit(1);
  }
}

// `--json` não garante que o expo-cli escreva SÓ json em stdout: com um `.env` no projeto ele
// anuncia o carregamento antes (`env: load .env.local .env` / `env: export ...`), e o `JSON.parse`
// cru morria nessas linhas — deixando o `lint` inteiro vermelho por decoração de CLI, não por
// skew. Recortar do primeiro `{` ao último `}` é o que torna a cerca imune a esse ruído sem
// afrouxar o que ela mede: se não houver objeto nenhum, ela continua falhando.
function extrairJson(stdout) {
  const inicio = stdout.indexOf('{');
  const fim = stdout.lastIndexOf('}');
  return inicio === -1 || fim <= inicio ? null : stdout.slice(inicio, fim + 1);
}

function parseSaida(stdout) {
  const json = extrairJson(stdout);
  if (json !== null) {
    try {
      return JSON.parse(json);
    } catch {
      /* cai no erro abaixo com a saída inteira à vista */
    }
  }
  console.error('❌ check-deps-skew: saída de `expo install --check --json` não é JSON válido.');
  console.error('   O formato pode ter mudado entre versões do expo-cli — confira manualmente:');
  console.error('   npx expo install --check --json');
  console.error(stdout);
  process.exit(1);
}

const stdout = rodarExpoInstallCheck();
const resultado = parseSaida(stdout);
const foraDoSdk = resultado.dependencies ?? [];

const instaladoPorPacote = new Map(foraDoSdk.map((dep) => [dep.packageName, dep]));

// Pacote fora do débito: ou é novo (não estava na lista), ou é conhecido mas mudou de versão
// instalada — os dois casos são "alguém tocou nessa dependência sem passar por `expo install`".
const excedentes = foraDoSdk.filter((dep) => DEBITO_CONHECIDO[dep.packageName] !== dep.actualVersion);

// Débito já pago: pacote que está na lista mas não aparece mais (ou não mais) no relatório do
// expo — ou seja, já está na versão esperada pelo SDK e continuar listado vira permissão morta.
const debitoJaPago = Object.entries(DEBITO_CONHECIDO).filter(([nome, versao]) => {
  const atual = instaladoPorPacote.get(nome);
  return !atual || atual.actualVersion !== versao;
});

if (excedentes.length > 0) {
  console.error('❌ Dependência fora da versão do SDK, fora do débito conhecido:');
  excedentes.forEach((dep) => {
    const permitido = DEBITO_CONHECIDO[dep.packageName];
    console.error(
      `   - ${dep.packageName}@${dep.actualVersion} (esperado ${dep.expectedVersionOrRange})` +
        (permitido ? ` — débito registrado era ${permitido}` : ' — não está no débito'),
    );
  });
  console.error('   Instale/alinhe com `npx expo install <pacote>` (nunca `pnpm add`) — é a causa-raiz do P0 #276.');
  console.error('   Se o skew é débito conhecido e intencional (ex.: aguardando #451), registre a versão exata em');
  console.error('   scripts/check-deps-skew.js (DEBITO_CONHECIDO).');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-deps-skew.js:');
  debitoJaPago.forEach(([nome, versao]) => {
    const atual = instaladoPorPacote.get(nome);
    console.error(
      `   - ${nome}: listado com ${versao}, hoje está ${atual ? `em ${atual.actualVersion} (ainda fora do SDK)` : 'alinhado à versão do SDK'}`,
    );
  });
  console.error('   Remova (ou atualize) a entrada em DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

console.log(
  `✅ nenhum skew de dependência novo (${Object.keys(DEBITO_CONHECIDO).length} pacote(s) de débito conhecido, fora da versão do SDK aguardando #451)`,
);
