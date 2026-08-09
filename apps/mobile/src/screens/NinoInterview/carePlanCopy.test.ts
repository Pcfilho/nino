import { resources } from '@/i18n/resources';

import { AGE_BANDS, buildCarePlan, EMPTY_ANSWERS, VACCINE_STATUSES } from './carePlan';


type Nested = { [key: string]: string | Nested };

function flatten(node: Nested, prefix = ''): [string, string][] {
  return Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [[path, value] as [string, string]] : flatten(value, path);
  });
}

const LOCALES = ['pt', 'en'] as const;

function planCopy(locale: (typeof LOCALES)[number]): [string, string][] {
  return flatten(resources[locale].translation.ninoInterview.plan as unknown as Nested);
}

describe('copy do plano de cuidado (#346, cerca clínica e cerca de promessa)', () => {
  it.each(LOCALES)('%s: nenhuma linha do plano afirma cadência ou calendário de vacina', (locale) => {
    const cadence =
      /ritmo d\w+ lembrete|lembretes? fica|espa[çc]\w* os lembretes|mais juntinho|calend[áa]rio de vacina|ao longo do ano|a cada \d+ (?:m[êe]s|meses|ano|semana)|de \d+ em \d+|reminder pace|pace of the reminders|spread the reminders|closer together|vaccine schedule|across the year|every \d+ (?:month|year|week)/i;

    for (const [key, value] of planCopy(locale)) {
      expect(`${key}: ${value}`).not.toMatch(cadence);
    }
  });

  it.each(LOCALES)('%s: nenhuma linha do plano faz afirmação clínica', (locale) => {
    const clinical =
      /doen[çc]|sintoma|diagn[óo]stic|vermífug|antipulga|dosagem|miligrama|s[íi]ndrome|displasia|prescri[çb]|disease|symptom|diagnos|dosage|milligram|syndrome|prescri/i;

    for (const [key, value] of planCopy(locale)) {
      expect(`${key}: ${value}`).not.toMatch(clinical);
    }
  });

  it.each(LOCALES)('%s: o card de vacina não deriva NADA da idade do pet', (locale) => {
    const ageWords =
      /filhote|idoso|nessa idade|ainda é jovem|little one|still little|senior|at this age/i;

    for (const [key, value] of planCopy(locale)) {
      if (!key.startsWith('vaccine.')) continue;
      expect(`${key}: ${value}`).not.toMatch(ageWords);
    }
  });

  it.each(LOCALES)('%s: promessa de lembrete só existe CONDICIONADA ao cadastro da carteira', (locale) => {
    const promises = /lembr|avis[oa]|remind/i;
    const condition =
      /quando voc[êe]|cadastr|se voc[êe]|assim que|once you|when you|whenever you|add .*record|after you/i;

    const promising = planCopy(locale).filter(([, value]) => promises.test(value));

    expect(promising.length).toBeGreaterThan(0);
    for (const [key, value] of promising) {
      expect(`${key}: ${value}`).toMatch(condition);
    }
  });

  it.each(LOCALES)('%s: o bloco `vaccine.schedule` não voltou a existir', (locale) => {
    const vaccine = resources[locale].translation.ninoInterview.plan.vaccine;

    expect(vaccine).not.toHaveProperty('schedule');
  });

  it.each(LOCALES)('%s: toda chave que o plano pode montar tem texto escrito', (locale) => {
    const written = new Map(planCopy(locale));
    const combos = [
      EMPTY_ANSWERS,
      ...AGE_BANDS.map((ageBand) => ({ ...EMPTY_ANSWERS, ageBand })),
      ...VACCINE_STATUSES.map((vaccineStatus) => ({ ...EMPTY_ANSWERS, vaccineStatus })),
      { ...EMPTY_ANSWERS, weightBand: 'md' as const, species: 'cat' as const },
      { ...EMPTY_ANSWERS, species: 'dog' as const, ageBand: 'senior' as const },
      { ...EMPTY_ANSWERS, weightKg: 8.5, species: 'dog' as const },
    ];

    for (const answers of combos) {
      for (const item of buildCarePlan(answers)) {
        for (const key of [item.titleKey, ...item.bodyKeys, item.actionKey ?? null]) {
          if (!key) continue;
          expect(written.get(key.replace('ninoInterview.plan.', ''))).toEqual(expect.any(String));
        }
      }
    }
  });
});
