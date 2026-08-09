import type { PetSizeCategory, Species } from '@nino/shared';


export const AGE_BANDS = ['puppy', 'young', 'adult', 'senior'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const WEIGHT_BANDS = ['xs', 'sm', 'md', 'lg'] as const;
export type WeightBand = (typeof WEIGHT_BANDS)[number];

export const VACCINE_STATUSES = ['upToDate', 'unsure', 'behind'] as const;
export type VaccineStatus = (typeof VACCINE_STATUSES)[number];

export interface ConfirmedTraits {
  breed: string | null;
  color: string | null;
  coat: string | null;
}

export interface InterviewAnswers {
  species: Species | null;
  traits: ConfirmedTraits;
  ageBand: AgeBand | null;
  weightBand: WeightBand | null;
  weightKg: number | null;
  vaccineStatus: VaccineStatus | null;
  name: string | null;
}

export const EMPTY_TRAITS: ConfirmedTraits = { breed: null, color: null, coat: null };

export const EMPTY_ANSWERS: InterviewAnswers = {
  species: null,
  traits: EMPTY_TRAITS,
  ageBand: null,
  weightBand: null,
  weightKg: null,
  vaccineStatus: null,
  name: null,
};

export type CarePlanItemId = 'vaccine' | 'weight' | 'watch';

export interface CarePlanItem {
  id: CarePlanItemId;
  known: boolean;
  titleKey: string;
  bodyKeys: string[];
  actionKey?: string;
}

const PREFIX = 'ninoInterview.plan';

export type WeightScale = 'dog' | 'cat' | 'unknown';

export function weightScaleFor(species: Species | null): WeightScale {
  if (species === 'cat') return 'cat';
  if (species === 'dog') return 'dog';
  return 'unknown';
}

export function weightBandLabelKey(species: Species | null, band: WeightBand): string {
  return `ninoInterview.weight.options.${weightScaleFor(species)}.${band}`;
}

export function sizeCategoryFor(species: Species | null, band: WeightBand): PetSizeCategory {
  if (weightScaleFor(species) === 'cat') {
    return band === 'lg' ? 'large' : band === 'md' ? 'medium' : 'small';
  }
  return band === 'xs' ? 'small' : band === 'sm' ? 'medium' : 'large';
}

export function parseWeightKgInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0 || value > 200) return null;
  return Math.round(value * 100) / 100;
}

export function formatWeightKg(weightKg: number, language: string): string {
  const texto = String(weightKg);
  return language.startsWith('pt') ? texto.replace('.', ',') : texto;
}

const WEIGHT_KG_CUTOFFS: Record<WeightScale, { small: number; medium: number }> = {
  dog: { small: 10, medium: 25 },
  cat: { small: 5, medium: 7 },
  unknown: { small: 5, medium: 15 },
};

export function sizeCategoryForWeightKg(
  species: Species | null,
  weightKg: number
): PetSizeCategory {
  const { small, medium } = WEIGHT_KG_CUTOFFS[weightScaleFor(species)];
  if (weightKg <= small) return 'small';
  if (weightKg <= medium) return 'medium';
  return 'large';
}

const AGE_BAND_MONTHS: Record<AgeBand, number> = {
  puppy: 6,
  young: 24,
  adult: 60,
  senior: 108,
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function estimatedBirthdate(band: AgeBand, today: Date = new Date()): string {
  const target = new Date(today.getFullYear(), today.getMonth() - AGE_BAND_MONTHS[band], 1);
  const lastDayOfTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDayOfTargetMonth);
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(day)}`;
}

function vaccineItem(answers: InterviewAnswers): CarePlanItem {
  const base = {
    id: 'vaccine' as const,
    titleKey: `${PREFIX}.vaccine.title`,
    actionKey: `${PREFIX}.vaccine.action`,
  };
  if (!answers.vaccineStatus) {
    return { ...base, known: false, bodyKeys: [`${PREFIX}.vaccine.unknown`] };
  }
  return { ...base, known: true, bodyKeys: [`${PREFIX}.vaccine.status.${answers.vaccineStatus}`] };
}

function weightItem(answers: InterviewAnswers): CarePlanItem {
  const base = { id: 'weight' as const, titleKey: `${PREFIX}.weight.title` };
  if (answers.weightKg !== null) {
    return { ...base, known: true, bodyKeys: [`${PREFIX}.weight.exact`, `${PREFIX}.weight.exactDose`] };
  }
  if (!answers.weightBand) {
    return { ...base, known: false, bodyKeys: [`${PREFIX}.weight.unknown`] };
  }
  return { ...base, known: true, bodyKeys: [`${PREFIX}.weight.band`, `${PREFIX}.weight.dose`] };
}

function watchItem(answers: InterviewAnswers): CarePlanItem {
  const bodyKeys: string[] = [];
  if (answers.ageBand) {
    const stage =
      answers.ageBand === 'puppy' ? 'puppy' : answers.ageBand === 'senior' ? 'senior' : 'steady';
    bodyKeys.push(`${PREFIX}.watch.age.${stage}`);
  }
  if (answers.species) bodyKeys.push(`${PREFIX}.watch.species.${answers.species}`);
  if (bodyKeys.length === 0) {
    return {
      id: 'watch',
      known: false,
      titleKey: `${PREFIX}.watch.title`,
      bodyKeys: [`${PREFIX}.watch.unknown`],
    };
  }
  return { id: 'watch', known: true, titleKey: `${PREFIX}.watch.title`, bodyKeys };
}

export function buildCarePlan(answers: InterviewAnswers): CarePlanItem[] {
  return [vaccineItem(answers), weightItem(answers), watchItem(answers)];
}

export function answeredCount(answers: InterviewAnswers, speciesAnswered = false): number {
  const weightAnswered = answers.weightBand !== null || answers.weightKg !== null;
  const questions = [answers.ageBand !== null, weightAnswered, answers.vaccineStatus !== null];
  return questions.filter(Boolean).length + (speciesAnswered ? 1 : 0);
}
