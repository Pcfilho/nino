import { z } from 'zod';

export const NINO_EXPRESSIONS = ['resting', 'happy', 'celebrating', 'concerned', 'sleeping'] as const;
export const ninoExpressionSchema = z.enum(NINO_EXPRESSIONS);
export type NinoExpression = z.infer<typeof ninoExpressionSchema>;

export const NINO_REACTIONS = [
  'duvida',
  'desculpas',
  'guiando',
  'pensando',
  'desenhando',
  'pintando',
  'sleeping-zzz',
] as const;
export const ninoReactionSchema = z.enum(NINO_REACTIONS);
export type NinoReaction = z.infer<typeof ninoReactionSchema>;

export const NINO_POSES = [...NINO_EXPRESSIONS, ...NINO_REACTIONS] as const;
export type NinoPose = NinoExpression | NinoReaction;

export const NINO_CARE_TYPES = [
  'medication_dose_given',
  'immunization_logged',
  'weight_logged',
  'diet_plan_saved',
] as const;
export const ninoCareTypeSchema = z.enum(NINO_CARE_TYPES);
export type NinoCareType = z.infer<typeof ninoCareTypeSchema>;

export const ninoEvolutionSchema = z.object({
  petId: z.uuid(),
  careCount: z.number().int().nonnegative(),
  milestone: z.number().int().nonnegative(),
  nextMilestone: z.number().int().nullable(),
  expression: ninoExpressionSchema,
  paused: z.boolean(),
  latestCareType: ninoCareTypeSchema.nullable(),
  latestCareAt: z.iso.datetime().nullable(),
});
export type NinoEvolution = z.infer<typeof ninoEvolutionSchema>;
