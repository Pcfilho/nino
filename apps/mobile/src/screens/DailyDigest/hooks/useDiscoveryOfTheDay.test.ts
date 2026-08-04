import { resources } from '@/i18n/resources';

import { DISCOVERY_COUNT, discoveryIndexFor } from './useDiscoveryOfTheDay';

const LOCALES = ['pt', 'en'] as const;
const SPECIES = ['dog', 'cat'] as const;

function discoveries(locale: (typeof LOCALES)[number], species: (typeof SPECIES)[number]) {
  return resources[locale].translation.dailyDigest.discovery[species] as Record<string, string>;
}

// A rotação é aritmética (`dayOfYear % N`) e o lote é i18n: as duas metades vivem em arquivos
// diferentes e nada as amarra. Acrescentar uma curiosidade sem mexer no `DISCOVERY_COUNT` cria um
// slot MORTO — a chave existe e nunca é sorteada, e nenhum tipo, lint ou render acusaria.
describe('descoberta do dia — a contagem do código bate com o lote do bundle', () => {
  it.each(LOCALES)('%s tem exatamente DISCOVERY_COUNT curiosidades por espécie', (locale) => {
    for (const species of SPECIES) {
      const lot = discoveries(locale, species);
      expect(Object.keys(lot)).toHaveLength(DISCOVERY_COUNT);
      // Índices contíguos de 0 a N-1: um buraco faria a rotação devolver `undefined` num dia do
      // ano específico, o defeito mais difícil de reproduzir que este card pode ter.
      for (let index = 0; index < DISCOVERY_COUNT; index += 1) {
        expect(typeof lot[String(index)]).toBe('string');
      }
    }
  });

  it.each(LOCALES)('%s interpola o nome do pet em toda curiosidade', (locale) => {
    for (const species of SPECIES) {
      for (const text of Object.values(discoveries(locale, species))) {
        expect(text).toContain('{{name}}');
      }
    }
  });
});

describe('descoberta do dia — rotação determinística (spec-11 §6)', () => {
  it('o mesmo dia devolve sempre o mesmo índice, a qualquer hora', () => {
    const morning = discoveryIndexFor(new Date(2026, 6, 29, 6, 30));
    const night = discoveryIndexFor(new Date(2026, 6, 29, 23, 59));

    expect(morning).toBe(night);
  });

  it('o dia seguinte anda uma posição', () => {
    const today = discoveryIndexFor(new Date(2026, 6, 29, 9));
    const tomorrow = discoveryIndexFor(new Date(2026, 6, 30, 9));

    expect(tomorrow).toBe((today + 1) % DISCOVERY_COUNT);
  });

  it('o índice nunca sai do lote, nem no último dia do ano', () => {
    for (let day = 0; day < 366; day += 1) {
      const date = new Date(2028, 0, 1 + day);
      const index = discoveryIndexFor(date);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(DISCOVERY_COUNT);
    }
  });
});
