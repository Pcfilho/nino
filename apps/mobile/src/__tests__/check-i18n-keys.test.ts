// Testa o guard do #240 (scripts/check-i18n-keys.js) nos dois sentidos (padrão do #238):
// funções puras isoladas com fixtures inline, mais duas integrações reais — árvore limpa da
// main passa, e uma chave inventada plantada num componente é barrada.
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  extractTCallsFromSource,
  findMissingInCalls,
  findMissingKeys,
  isKeyMissingInLocale,
  isPrefixMissingInLocale,
} from '../../scripts/check-i18n-keys';

describe('extractTCallsFromSource', () => {
  it('extrai chave literal de t(\'...\')', () => {
    const calls = extractTCallsFromSource(`t('common.save');`, 'x.tsx');
    expect(calls).toEqual([{ key: 'common.save', dynamic: false, line: 1 }]);
  });

  it('ignora o 2º argumento (params de interpolação/pluralização)', () => {
    const calls = extractTCallsFromSource(`t('items.count', { count: 2 });`, 'x.tsx');
    expect(calls).toEqual([{ key: 'items.count', dynamic: false, line: 1 }]);
  });

  it('extrai só o prefixo estático de uma chave dinâmica (template literal)', () => {
    const calls = extractTCallsFromSource('t(`petProfile.species.${pet.species}`);', 'x.tsx');
    expect(calls).toEqual([{ key: 'petProfile.species.', dynamic: true, line: 1 }]);
  });

  it('reconhece i18n.t(...) (instância direta, fora de hook) além de t(...)', () => {
    const calls = extractTCallsFromSource(`i18n.t('medications.given');`, 'x.tsx');
    expect(calls).toEqual([{ key: 'medications.given', dynamic: false, line: 1 }]);
  });

  it('ignora primeiro argumento não estaticamente analisável (chamada de função)', () => {
    const calls = extractTCallsFromSource(`t(petVoiceKey('diets.reminderBody', enabled));`, 'x.tsx');
    expect(calls).toEqual([]);
  });

  it('acha chamadas t() aninhadas dentro de outra chamada t()', () => {
    const calls = extractTCallsFromSource(
      "t('diets.perMeal', { unit: t(`diets.units.${unit}`) });",
      'x.tsx',
    );
    expect(calls).toEqual([
      { key: 'diets.perMeal', dynamic: false, line: 1 },
      { key: 'diets.units.', dynamic: true, line: 1 },
    ]);
  });
});

describe('isKeyMissingInLocale', () => {
  const tree = {
    common: { hello: 'Olá' },
    items: { count_one: '{{count}} item', count_other: '{{count}} itens' },
    messages: ['Um', 'Dois'],
  };

  it('chave existente (string) não está faltando', () => {
    expect(isKeyMissingInLocale(tree, 'common.hello')).toBe(false);
  });

  it('chave inventada, sem forma plural irmã, está faltando', () => {
    expect(isKeyMissingInLocale(tree, 'common.doesNotExist')).toBe(true);
  });

  it('chave-base de pluralização (só existe via _one/_other) não está faltando', () => {
    // Pitfall #1 da issue: `t('items.count', { count })` resolve por items.count_one/_other —
    // a chave literal `items.count` nunca existe e ainda assim está correta.
    expect(isKeyMissingInLocale(tree, 'items.count')).toBe(false);
  });

  it('array (uso com returnObjects: true) não está faltando', () => {
    expect(isKeyMissingInLocale(tree, 'messages')).toBe(false);
  });
});

describe('isPrefixMissingInLocale', () => {
  const tree = { petProfile: { species: { dog: 'Cão', cat: 'Gato' } }, empty: {} };

  it('prefixo com filhos não está faltando', () => {
    expect(isPrefixMissingInLocale(tree, 'petProfile.species')).toBe(false);
  });

  it('prefixo estático vazio (template sem parte fixa) não é checado', () => {
    expect(isPrefixMissingInLocale(tree, '')).toBe(false);
  });

  it('prefixo inexistente está faltando', () => {
    expect(isPrefixMissingInLocale(tree, 'petProfile.doesNotExist')).toBe(true);
  });

  it('prefixo que resolve mas não tem filhos está faltando', () => {
    expect(isPrefixMissingInLocale(tree, 'empty')).toBe(true);
  });
});

describe('findMissingInCalls', () => {
  const resources = {
    pt: { translation: { common: { hello: 'Olá' } } },
    en: { translation: {} },
  };

  it('relata só os idiomas em que a chave falta', () => {
    const missing = findMissingInCalls(
      [{ key: 'common.hello', dynamic: false, line: 3 }],
      resources,
      'src/x.tsx',
    );
    expect(missing).toEqual([{ file: 'src/x.tsx', line: 3, key: 'common.hello', locales: ['en'] }]);
  });

  it('árvore de chamadas vazia não gera achados', () => {
    expect(findMissingInCalls([], resources, 'src/x.tsx')).toEqual([]);
  });
});

describe('findMissingKeys — integração', () => {
  it('a árvore real do app (main) não tem chave t() sem tradução', () => {
    expect(findMissingKeys()).toEqual([]);
  });

  describe('violação plantada num diretório temporário', () => {
    let tmpRoot: string;
    let resourcesPath: string;

    beforeAll(() => {
      tmpRoot = mkdtempSync(join(tmpdir(), 'i18n-guard-'));
      resourcesPath = join(tmpRoot, 'resources.fixture.ts');
      writeFileSync(
        resourcesPath,
        `export const resources = {
          pt: { translation: { common: { hello: 'Olá' }, species: { dog: 'Cão', cat: 'Gato' } } },
          en: { translation: { common: { hello: 'Hello' }, species: { dog: 'Dog', cat: 'Cat' } } },
        } as const;`,
      );
      mkdirSync(join(tmpRoot, 'clean'));
      writeFileSync(
        join(tmpRoot, 'clean', 'Clean.tsx'),
        `export function Clean({ t, species }: any) {
          return [t('common.hello'), t(\`species.\${species}\`)];
        }`,
      );
      mkdirSync(join(tmpRoot, 'dirty'));
      writeFileSync(
        join(tmpRoot, 'dirty', 'Dirty.tsx'),
        `export function Dirty({ t }: any) {
          return t('common.doesNotExist');
        }`,
      );
    });

    afterAll(() => {
      rmSync(tmpRoot, { recursive: true, force: true });
    });

    it('árvore limpa passa (0 achados)', () => {
      expect(findMissingKeys({ srcDir: join(tmpRoot, 'clean'), resourcesPath })).toEqual([]);
    });

    it('chave inventada plantada é barrada', () => {
      const missing = findMissingKeys({ srcDir: join(tmpRoot, 'dirty'), resourcesPath });
      expect(missing).toHaveLength(1);
      expect(missing[0]).toMatchObject({ key: 'common.doesNotExist', locales: ['pt', 'en'] });
    });
  });
});
