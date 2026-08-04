#!/usr/bin/env node
// O app não tem dark mode em lugar nenhum (zero `useColorScheme`/`dark:`/`Appearance`, todos os
// tokens são da paleta clara — CLAUDE.md, tokens.js). `userInterfaceStyle: "automatic"` faz o
// UIKit seguir a aparência do SISTEMA mesmo assim, e quem paga a conta é a superfície nativa que
// o JS não pinta: os nove formSheet nativos (_layout.tsx) têm `contentStyle: { backgroundColor:
// 'transparent' }` DE PROPÓSITO (docs/design/native-ios-liquid-glass.md:64-66 — o material vem
// do sistema, não envolver em GlassView), então em dark o material do sheet nasce quase preto sob
// texto grafite claro (#571, medido no TestFlight build 20: "bottomsheet está darkmode, não
// consigo ler"). Esta cerca trava `userInterfaceStyle` em `"light"` até o dia em que o app tiver
// paleta escura de verdade — aí ela deve ser reescrita para exigir o par completo (dark tokens +
// telas testadas), não só apagada.
//
// A cerca tem DUAS metades porque o defeito tem duas metades. `app.json` é só a INTENÇÃO: quem o
// UIKit lê em runtime é `UIUserInterfaceStyle` no Info.plist, que só existe depois do `expo
// prebuild`. Como `ios/` é CNG e gitignorado, ele não acompanha o `app.json` — depois do #577
// (que trocou `automatic` por `light`) o `ios/` local continuou com `Automatic` e o mesmo sheet
// escuro voltou a reproduzir com a fonte de verdade JÁ CORRIGIDA, invisível para lint/test/CI
// porque nada olhava o artefato gerado. A segunda metade fecha esse buraco: se o `ios/` existe e
// está velho, o lint fica vermelho pedindo `npx expo prebuild -p ios` em vez de deixar o binário
// mentir. Em CI e em clone novo não há `ios/` — nada a validar, a metade nativa se cala.
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const APP_JSON_PATH = path.join(MOBILE_ROOT, 'app.json');
const IOS_ROOT = path.join(MOBILE_ROOT, 'ios');

const REQUIRED = 'light';
// `withIosUserInterfaceStyle` (@expo/prebuild-config) mapeia light|dark|automatic para
// Light|Dark|Automatic — o Info.plist é capitalizado, o app.json não.
const REQUIRED_INFO_PLIST = 'Light';

// Diretórios que o prebuild/CocoaPods criam dentro de `ios/` e que nunca são o alvo do app.
const IOS_NON_APP_DIRS = new Set(['Pods', 'build']);

/** Lê `UIUserInterfaceStyle` de um Info.plist XML. Devolve `null` quando a chave não existe. */
function readUserInterfaceStyleFromInfoPlist(plistXml) {
  const match = plistXml.match(/<key>UIUserInterfaceStyle<\/key>\s*<string>([^<]*)<\/string>/);
  return match ? match[1] : null;
}

/** Caminhos de `ios/<Target>/Info.plist` gerados pelo prebuild. Vazio quando não há `ios/`. */
function findGeneratedInfoPlists(iosRoot) {
  if (!existsSync(iosRoot)) return [];

  return readdirSync(iosRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !IOS_NON_APP_DIRS.has(entry.name))
    .map((entry) => path.join(iosRoot, entry.name, 'Info.plist'))
    .filter((plistPath) => existsSync(plistPath));
}

module.exports = { readUserInterfaceStyleFromInfoPlist, findGeneratedInfoPlists };

if (require.main === module) {
  const appJson = JSON.parse(readFileSync(APP_JSON_PATH, 'utf8'));
  const atual = appJson.expo && appJson.expo.userInterfaceStyle;

  if (atual !== REQUIRED) {
    console.error(
      `❌ app.json: userInterfaceStyle é ${JSON.stringify(atual ?? null)}, esperado "${REQUIRED}".`,
    );
    console.error(
      '   O app não tem dark mode implementado — seguir o sistema pinta as superfícies nativas ' +
        '(os formSheet, que dependem do material do UIKit) de escuro sob texto da paleta clara (#571).',
    );
    process.exit(1);
  }

  console.log(`✅ app.json: userInterfaceStyle = "${REQUIRED}"`);

  const plists = findGeneratedInfoPlists(IOS_ROOT);
  const stale = plists
    .map((plistPath) => ({
      plistPath,
      style: readUserInterfaceStyleFromInfoPlist(readFileSync(plistPath, 'utf8')),
    }))
    .filter(({ style }) => style !== REQUIRED_INFO_PLIST);

  if (stale.length > 0) {
    for (const { plistPath, style } of stale) {
      console.error(
        `❌ ${path.relative(MOBILE_ROOT, plistPath)}: UIUserInterfaceStyle é ` +
          `${JSON.stringify(style)}, esperado ${JSON.stringify(REQUIRED_INFO_PLIST)}.`,
      );
    }
    console.error(
      '   O `ios/` gerado está mais velho que o app.json: o binário compilado dele segue o tema do\n' +
        '   SISTEMA e os formSheet nascem escuros em dark mode, mesmo com a configuração certa.\n' +
        '   Conserto: `npx expo prebuild -p ios` e recompile o app (a mudança é nativa, não pega por\n' +
        '   Fast Refresh).',
    );
    process.exit(1);
  }

  if (plists.length > 0) {
    console.log(`✅ ios/: UIUserInterfaceStyle = "${REQUIRED_INFO_PLIST}" (${plists.length})`);
  }
}
