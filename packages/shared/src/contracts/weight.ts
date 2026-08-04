import { z } from 'zod';

import type { PetSizeCategory } from '../domain';

// #404: teto compartilhado com a UI (WeightCurve `notes` TextInput usa o mesmo valor em
// `maxLength`) — a amarração schema↔UI da issue quer que o limite do campo venha de UMA fonte,
// não de um número repetido à mão na tela que dessincroniza do schema.
export const WEIGHT_KG_MAX = 200;
export const WEIGHT_NOTES_MAX_LENGTH = 500;

export const createWeightEntrySchema = z.object({
  weightKg: z.number().positive().max(WEIGHT_KG_MAX).multipleOf(0.01),
  measuredAt: z.iso.date(),
  notes: z.string().trim().max(WEIGHT_NOTES_MAX_LENGTH).nullable().default(null),
});
export type CreateWeightEntry = z.infer<typeof createWeightEntrySchema>;
export type CreateWeightEntryInput = z.input<typeof createWeightEntrySchema>;

export const updateWeightEntrySchema = z
  .object({
    weightKg: z.number().positive().max(WEIGHT_KG_MAX).multipleOf(0.01),
    measuredAt: z.iso.date(),
    notes: z.string().trim().max(WEIGHT_NOTES_MAX_LENGTH).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdateWeightEntry = z.infer<typeof updateWeightEntrySchema>;

export const weightEntrySchema = createWeightEntrySchema.extend({
  id: z.uuid(),
  petId: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type WeightEntry = z.infer<typeof weightEntrySchema>;

export const WEIGHT_TRENDS = ['insufficient_data', 'stable', 'gaining', 'losing'] as const;
export const weightTrendSchema = z.enum(WEIGHT_TRENDS);
export type WeightTrend = z.infer<typeof weightTrendSchema>;

export type WeightBenchmark = { minKg: number; maxKg: number };

const BENCHMARKS = {
  dog: { small: [1, 10], medium: [10, 25], large: [25, 45] },
  cat: { small: [2, 4], medium: [4, 6], large: [6, 10] },
} as const;

export const WEIGHT_BENCHMARK_VERSION = 'nino-static-species-size-v1';

export function weightBenchmark(
  species: 'dog' | 'cat',
  size: PetSizeCategory
): WeightBenchmark {
  const [minKg, maxKg] = BENCHMARKS[species][size];
  return { minKg, maxKg };
}

export function weightTrend(entries: Pick<WeightEntry, 'weightKg' | 'measuredAt'>[]): WeightTrend {
  if (entries.length < 2) return 'insufficient_data';
  const sorted = [...entries].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));
  const previous = sorted.at(-2)!.weightKg;
  const current = sorted.at(-1)!.weightKg;
  const variation = (current - previous) / previous;
  if (Math.abs(variation) < 0.05) return 'stable';
  return variation > 0 ? 'gaining' : 'losing';
}
