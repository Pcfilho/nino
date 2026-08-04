import { z } from 'zod';

// `concerned`/`sleeping` (spec-08 §1, gate de arte 2026-07-21, #262): estados de verdade —
// computados pelo backend a partir de gatilhos objetivos (dose atrasada, vacina vencendo,
// janela noturna) — por isso entram no CONTRATO DE EXPRESSÕES (spec-08 §4), ao lado de
// resting/happy/celebrating, e não em NINO_REACTIONS abaixo. #262 entrega só arte+contrato:
// os gatilhos/precedência (spec-08 §1) que os populam de verdade são issue própria de lógica.
export const NINO_EXPRESSIONS = ['resting', 'happy', 'celebrating', 'concerned', 'sleeping'] as const;
export const ninoExpressionSchema = z.enum(NINO_EXPRESSIONS);
export type NinoExpression = z.infer<typeof ninoExpressionSchema>;

// Reactions do adendo mascote-guia (#296/#297) — escolhidas pela TELA, não pelo backend
// (nunca entram no domínio de `expression` acima: `desculpas` ali violaria o ADR 0007).
// `pensando`/`desenhando`/`pintando` (spec 13, #317/#318): ciclo de loading do NinoGuide.
// `sleeping-zzz` (#262): variante de asset de `sleeping` escolhida pelo NinoBondCard (decisão
// (c) do gate 2026-07-21) — o backend só sabe de `sleeping`, é a TELA que troca o asset.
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

// União das duas — só pra tipar o mapa de assets do NinoMascot (MASCOT_SOURCES).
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
