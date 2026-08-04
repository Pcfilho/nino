import { resources } from '@/i18n/resources';

import { AGE_BANDS, buildCarePlan, EMPTY_ANSWERS, VACCINE_STATUSES } from './carePlan';

/**
 * Cerca mecânica do PLANO DE CUIDADO (#346), irmã da que a #348 pôs nas curiosidades.
 *
 * A da #348 cobre só `ninoInterview.curiosities.*`, e o plano faz afirmações MUITO mais fortes:
 * é o Nino dizendo o que ele vai fazer com a saúde do pet. A revisão adversarial achou aqui
 * quatro promessas que o app é estruturalmente incapaz de cumprir — um lembrete que nunca
 * dispararia e três cadências de vacina derivadas da idade que não existem em lugar nenhum do
 * código. Este arquivo é o que impede a volta.
 *
 * Duas leis, ambas do §10.2/§10.5:
 * 1. O plano não faz fala clínica (calendário, cadência, dose, diagnóstico) — isso é do Dr. Pet.
 * 2. O plano não promete o que o app não faz. Lembrete de imunização nasce SÓ do `nextDueAt` de
 *    uma linha já cadastrada na carteira (`useImmunizations.ts`), e a entrevista de propósito não
 *    cadastra linha nenhuma (`useInterviewPersistence.ts`). Logo: prometer lembrete só vale
 *    CONDICIONADO ao cadastro da carteira.
 */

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
    // Cada um destes padrões saiu de uma string REAL que estava no branch e foi removida.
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
    // Faixa etária dentro do card de vacina é cadência clínica disfarçada — foi exatamente
    // "Como ele ainda é filhote, meus lembretes ficam mais juntinhos" que caiu.
    const ageWords =
      /filhote|idoso|nessa idade|ainda é jovem|little one|still little|senior|at this age/i;

    for (const [key, value] of planCopy(locale)) {
      if (!key.startsWith('vaccine.')) continue;
      expect(`${key}: ${value}`).not.toMatch(ageWords);
    }
  });

  it.each(LOCALES)('%s: promessa de lembrete só existe CONDICIONADA ao cadastro da carteira', (locale) => {
    // O app só consegue lembrar a partir de uma linha já cadastrada. "eu aviso quando o próximo
    // reforço chegar perto" (incondicional) é mentira; "cadastre a carteira e eu te lembro" é
    // verdade. A cerca não proíbe a promessa — proíbe a promessa SOLTA.
    const promises = /lembr|avis[oa]|remind/i;
    const condition =
      /quando voc[êe]|cadastr|se voc[êe]|assim que|once you|when you|whenever you|add .*record|after you/i;

    const promising = planCopy(locale).filter(([, value]) => promises.test(value));

    // Não-vacuidade: se ninguém promete nada, a cerca não está medindo coisa alguma.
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
      // #peso-digitado: combo novo, senao as chaves `weight.exact`/`weight.exactDose` nunca
      // seriam exercitadas por esta cerca.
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
