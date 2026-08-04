import { z } from 'zod';

export const PORTION_UNITS = ['g', 'ml', 'unit'] as const;
export const portionUnitSchema = z.enum(PORTION_UNITS);
export type PortionUnit = z.infer<typeof portionUnitSchema>;

// #404 (regra 6/8): teto compartilhado com a UI (DietPlan usa os mesmos valores em `maxLength`
// e nos limites de adicionar/remover horário) — mesma amarração schema↔UI já usada em
// `weight.ts`/`immunization.ts`/`medical-record.ts`. `MEALS_PER_DAY_MAX` e `MEALS_PER_DAY_MIN`
// também limitam quantas linhas de horário a tela deixa existir (a lista NUNCA passa do teto
// que o schema aceita).
export const DIET_FOOD_NAME_MAX_LENGTH = 160;
export const DIET_PORTION_AMOUNT_MAX = 10_000;
export const DIET_NOTES_MAX_LENGTH = 1000;
export const MEALS_PER_DAY_MIN = 1;
export const MEALS_PER_DAY_MAX = 8;

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const dietPlanFieldsSchema = z.object({
    foodName: z.string().trim().min(1).max(DIET_FOOD_NAME_MAX_LENGTH),
    portionAmount: z.number().positive().max(DIET_PORTION_AMOUNT_MAX).multipleOf(0.01),
    portionUnit: portionUnitSchema,
    mealsPerDay: z.number().int().min(MEALS_PER_DAY_MIN).max(MEALS_PER_DAY_MAX),
    times: z.array(timeSchema).min(MEALS_PER_DAY_MIN).max(MEALS_PER_DAY_MAX),
    notes: z.string().trim().max(DIET_NOTES_MAX_LENGTH).nullable().default(null),
    active: z.boolean().default(true),
  });

const validateMealTimes = (
  value: { times: string[]; mealsPerDay: number },
  context: z.RefinementCtx
) => {
    if (new Set(value.times).size !== value.times.length)
      context.addIssue({ code: 'custom', path: ['times'], message: 'times must be unique' });
    if (value.times.length !== value.mealsPerDay)
      context.addIssue({ code: 'custom', path: ['times'], message: 'times must match mealsPerDay' });
  };

export const createDietPlanSchema = dietPlanFieldsSchema.superRefine(validateMealTimes);
export type CreateDietPlan = z.infer<typeof createDietPlanSchema>;
export type CreateDietPlanInput = z.input<typeof createDietPlanSchema>;

export const updateDietPlanSchema = dietPlanFieldsSchema
  .omit({ notes: true, active: true })
  .extend({
    notes: z.string().trim().max(1000).nullable(),
    active: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdateDietPlan = z.infer<typeof updateDietPlanSchema>;

export const dietPlanSchema = createDietPlanSchema.extend({
  id: z.uuid(),
  petId: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DietPlan = z.infer<typeof dietPlanSchema>;

export function dailyPortion(plan: Pick<DietPlan, 'portionAmount' | 'mealsPerDay'>): number {
  return Math.round(plan.portionAmount * plan.mealsPerDay * 100) / 100;
}
