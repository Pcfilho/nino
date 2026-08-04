import fs from 'node:fs';
import path from 'node:path';

// ============================================================================================
// #257 · spec-06 §7 — ÍCONE **OU** EMOJI POR BOTÃO, NUNCA OS DOIS.
//
// O defeito relatado (o 📷📷 da Captura: SF Symbol de câmera + emoji na string) já estava
// corrigido quando esta cerca nasceu. Ela existe porque a issue pedia uma VARREDURA, e varredura
// feita à mão vale para o dia em que foi feita — o defeito volta no próximo botão que alguém
// escrever com emoji no título.
//
// A cerca lê o código-fonte de propósito: o defeito é a COMBINAÇÃO de duas coisas que vivem em
// arquivos diferentes (o `icon` no componente, o emoji na chave de i18n), e nenhuma das duas é
// errada sozinha. Renderizar cada botão do app custaria caro e ainda dependeria de a tela estar
// montável em teste; ler a combinação é barato e não tem falso-negativo por tela não coberta.
// ============================================================================================

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const SRC = path.join(__dirname, '..');

/** Mapa `chave.aninhada` → valor literal, para o idioma pedido. */
function translationValues(locale: 'pt' | 'en'): Map<string, string> {
  const source = fs.readFileSync(path.join(SRC, 'i18n/resources.ts'), 'utf8');
  const stack: { indent: number; key: string }[] = [];
  const values = new Map<string, string>();
  for (const line of source.split('\n')) {
    const match = line.match(/^(\s*)([a-zA-Z0-9_]+):\s*(\{)?(.*)/);
    if (!match) continue;
    const [, spaces, key, isObject, rest] = match;
    const indent = spaces.length;
    while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop();
    if (isObject) {
      stack.push({ indent, key });
      continue;
    }
    const full = [...stack.map((entry) => entry.key), key].join('.');
    const prefix = `${locale}.translation.`;
    if (full.startsWith(prefix)) values.set(full.slice(prefix.length), rest);
  }
  return values;
}

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, found);
    else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) found.push(full);
  }
  return found;
}

describe('spec-06 §7 — botão com ícone não carrega emoji no título (#257)', () => {
  it.each(['pt', 'en'] as const)('nenhum <Button icon> tem emoji no título (%s)', (locale) => {
    const values = translationValues(locale);
    const offenders: string[] = [];

    for (const file of sourceFiles(SRC)) {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/<Button[^>]*?>/gs)) {
        const tag = match[0];
        if (!/\bicon=/.test(tag)) continue;
        const titleKey = tag.match(/title=\{t\('([^']+)'/)?.[1];
        if (!titleKey) continue;
        const value = values.get(titleKey);
        if (value && EMOJI.test(value)) {
          offenders.push(`${path.relative(SRC, file)} → ${titleKey} = ${value.trim()}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  // O irmão FALADO do mesmo defeito: emoji em `accessibilityLabel` não aparece na tela, mas o
  // leitor de tela o anuncia ("câmera com flash Capturar"). Foi assim que o `capture.shutter`
  // escapou da varredura visual da issue.
  it.each(['pt', 'en'] as const)('nenhum accessibilityLabel carrega emoji (%s)', (locale) => {
    const values = translationValues(locale);
    const offenders: string[] = [];

    for (const file of sourceFiles(SRC)) {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/accessibilityLabel=\{t\('([^']+)'/g)) {
        const value = values.get(match[1]!);
        if (value && EMOJI.test(value)) {
          offenders.push(`${path.relative(SRC, file)} → ${match[1]} = ${value.trim()}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
