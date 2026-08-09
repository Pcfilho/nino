#!/usr/bin/env node
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const MOBILE_ROOT = path.join(__dirname, '..');
const APP_JSON_PATH = path.join(MOBILE_ROOT, 'app.json');
const IOS_ROOT = path.join(MOBILE_ROOT, 'ios');

const REQUIRED = 'light';
const REQUIRED_INFO_PLIST = 'Light';

const IOS_NON_APP_DIRS = new Set(['Pods', 'build']);

function readUserInterfaceStyleFromInfoPlist(plistXml) {
  const match = plistXml.match(/<key>UIUserInterfaceStyle<\/key>\s*<string>([^<]*)<\/string>/);
  return match ? match[1] : null;
}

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
