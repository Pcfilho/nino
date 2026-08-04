import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { resources } from '@/i18n/resources';

import { CURIOSITY_SLUGS, curiositySlugForBreed } from './breedCuriosity';

describe('curiositySlugForBreed (#348, lista curada local)', () => {
  it('casa o vira-lata caramelo com a curiosidade de SRD de cao', () => {
    expect(curiositySlugForBreed('vira-lata caramelo', 'dog')).toBe('srdDog');
    expect(curiositySlugForBreed('Vira Lata', 'dog')).toBe('srdDog');
    expect(curiositySlugForBreed('sem raça definida', 'dog')).toBe('srdDog');
    expect(curiositySlugForBreed('SRD', 'dog')).toBe('srdDog');
  });

  it('usa a especie pra desempatar o SRD', () => {
    expect(curiositySlugForBreed('sem raça definida', 'cat')).toBe('srdCat');
    expect(curiositySlugForBreed('srd', null)).toBe('srdDog');
  });

  it('ignora acento, caixa e hifen no palpite da vision', () => {
    expect(curiositySlugForBreed('Shih-Tzu', 'dog')).toBe('shihTzu');
    expect(curiositySlugForBreed('SHIH TZU', 'dog')).toBe('shihTzu');
    expect(curiositySlugForBreed('siamês', 'cat')).toBe('siames');
    expect(curiositySlugForBreed('  golden retriever  ', 'dog')).toBe('golden');
  });

  it('devolve null pra raca sem curiosidade escrita, e pra raca ausente', () => {
    expect(curiositySlugForBreed('border collie', 'dog')).toBeNull();
    expect(curiositySlugForBreed('akita inu', 'dog')).toBeNull();
    expect(curiositySlugForBreed('', 'dog')).toBeNull();
    expect(curiositySlugForBreed('   ', 'dog')).toBeNull();
    expect(curiositySlugForBreed(null, 'dog')).toBeNull();
    expect(curiositySlugForBreed(undefined, 'cat')).toBeNull();
  });

  it('todo slug tem texto escrito em pt E en', () => {
    for (const slug of CURIOSITY_SLUGS) {
      expect(typeof resources.pt.translation.ninoInterview.curiosities[slug]).toBe('string');
      expect(typeof resources.en.translation.ninoInterview.curiosities[slug]).toBe('string');
    }
  });

  it('nenhuma curiosidade faz afirmacao clinica (spec-06 §10.5, territorio do Dr. Pet)', () => {
    // Cerca mecanica: a lei mora no comentario junto da lista; este teste a torna cobravel.
    const clinical =
      /doen[çc]|sa[úu]de|veterin[áa]ri|rem[ée]di|medica|vacina|s[íi]ndrome|displasia|al[ée]rgi|expectativa de vida|vive em m[ée]dia|problema respirat|disease|health|vet |medicine|vaccine|syndrome|allerg|life expectancy|lives on average/i;
    for (const slug of CURIOSITY_SLUGS) {
      expect(resources.pt.translation.ninoInterview.curiosities[slug]).not.toMatch(clinical);
      expect(resources.en.translation.ninoInterview.curiosities[slug]).not.toMatch(clinical);
    }
  });

  it('nenhuma chamada de IA em runtime: o slot nao importa cliente de IA nem faz rede', () => {
    const sources = [
      readFileSync(join(__dirname, 'breedCuriosity.ts'), 'utf8'),
      readFileSync(join(__dirname, 'components/BreedCuriosity.tsx'), 'utf8'),
    ].join('\n');

    expect(sources).not.toMatch(/useAI|modules\/ai|apiRequest|fetch\(|useQuery|useMutation/);
  });
});
