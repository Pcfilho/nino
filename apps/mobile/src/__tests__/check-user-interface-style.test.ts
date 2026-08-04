import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  findGeneratedInfoPlists,
  readUserInterfaceStyleFromInfoPlist,
} from '../../scripts/check-user-interface-style';

function infoPlist(style: string | null): string {
  const entry = style === null ? '' : `\t<key>UIUserInterfaceStyle</key>\n\t<string>${style}</string>\n`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<plist version="1.0">',
    '<dict>',
    '\t<key>CFBundleName</key>',
    '\t<string>$(PRODUCT_NAME)</string>',
    entry + '</dict>',
    '</plist>',
  ].join('\n');
}

describe('cerca do userInterfaceStyle: metade nativa (Info.plist gerado)', () => {
  let iosRoot: string;

  beforeEach(() => {
    iosRoot = path.join(mkdtempSync(path.join(tmpdir(), 'nino-uis-')), 'ios');
  });

  afterEach(() => {
    rmSync(path.dirname(iosRoot), { recursive: true, force: true });
  });

  function writeTarget(name: string, style: string | null) {
    mkdirSync(path.join(iosRoot, name), { recursive: true });
    writeFileSync(path.join(iosRoot, name, 'Info.plist'), infoPlist(style));
  }

  // O defeito real: `expo prebuild` rodado ANTES do #577 deixou `Automatic` no Info.plist, e o
  // app.json corrigido depois não reescreve `ios/` sozinho (CNG é gitignorado). É esse valor —
  // não o do app.json — que o UIKit lê, então é ele que precisa ficar vermelho.
  it('lê Automatic de um prebuild velho', () => {
    expect(readUserInterfaceStyleFromInfoPlist(infoPlist('Automatic'))).toBe('Automatic');
  });

  it('lê Light de um prebuild alinhado com o app.json', () => {
    expect(readUserInterfaceStyleFromInfoPlist(infoPlist('Light'))).toBe('Light');
  });

  it('devolve null quando a chave nem existe no Info.plist', () => {
    expect(readUserInterfaceStyleFromInfoPlist(infoPlist(null))).toBeNull();
  });

  it('acha o Info.plist do alvo do app', () => {
    writeTarget('Nino', 'Light');

    expect(findGeneratedInfoPlists(iosRoot)).toEqual([path.join(iosRoot, 'Nino', 'Info.plist')]);
  });

  // Sem esta exclusão a cerca reprovaria por causa de um Info.plist de dependência, que não tem
  // nada a ver com a aparência do app — falso vermelho é cerca que o time aprende a ignorar.
  it('ignora Pods/ e build/, que não são o alvo do app', () => {
    writeTarget('Nino', 'Light');
    writeTarget('Pods', 'Automatic');
    writeTarget('build', 'Automatic');

    expect(findGeneratedInfoPlists(iosRoot)).toEqual([path.join(iosRoot, 'Nino', 'Info.plist')]);
  });

  // Em CI e em clone novo não existe `ios/` — a metade nativa precisa se calar, não explodir.
  it('não encontra nada quando o projeto nativo não foi gerado', () => {
    expect(existsSync(iosRoot)).toBe(false);
    expect(findGeneratedInfoPlists(iosRoot)).toEqual([]);
  });
});
