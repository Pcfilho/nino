import { z } from 'zod';

import { speciesSchema } from '../domain';

export const IMMUNIZATION_KINDS = ['vaccine', 'dewormer', 'flea_tick'] as const;
export const immunizationKindSchema = z.enum(IMMUNIZATION_KINDS);
export type ImmunizationKind = z.infer<typeof immunizationKindSchema>;

export const IMMUNIZATION_STATUSES = ['up_to_date', 'due_soon', 'overdue'] as const;
export const immunizationStatusSchema = z.enum(IMMUNIZATION_STATUSES);
export type ImmunizationStatus = z.infer<typeof immunizationStatusSchema>;

export const CORE_VACCINE_KEYS = ['dog_polyvalent', 'cat_trivalent', 'rabies'] as const;
export const coreVaccineKeySchema = z.enum(CORE_VACCINE_KEYS);
export type CoreVaccineKey = z.infer<typeof coreVaccineKeySchema>;

export const CORE_VACCINE_ANTIGENS = [
  'cdv',
  'cav',
  'cpv_2',
  'fpv',
  'fhv_1',
  'fcv',
  'rabies',
] as const;
export const coreVaccineAntigenSchema = z.enum(CORE_VACCINE_ANTIGENS);
export type CoreVaccineAntigen = z.infer<typeof coreVaccineAntigenSchema>;

export const CORE_VACCINE_SOURCES = ['wsava_vgg_2024'] as const;
export const coreVaccineSourceSchema = z.enum(CORE_VACCINE_SOURCES);
export type CoreVaccineSource = z.infer<typeof coreVaccineSourceSchema>;

export const coreVaccinationStatusSchema = z.union([
  z.literal('not_registered'),
  immunizationStatusSchema,
]);
export type CoreVaccinationStatus = z.infer<typeof coreVaccinationStatusSchema>;

// #404: mesma amarração schema↔UI do `WEIGHT_NOTES_MAX_LENGTH` (weight.ts) — a tela de vacinas
// usa estas constantes no `maxLength` dos campos de texto, uma fonte só.
export const IMMUNIZATION_NAME_MAX_LENGTH = 120;
export const IMMUNIZATION_PRODUCT_MAX_LENGTH = 160;
export const IMMUNIZATION_NOTES_MAX_LENGTH = 1000;
export const IMMUNIZATION_REMINDER_DAYS_MAX = 90;

export const createImmunizationSchema = z.object({
  kind: immunizationKindSchema,
  coreVaccineKey: coreVaccineKeySchema.nullable().default(null),
  name: z.string().trim().min(1).max(IMMUNIZATION_NAME_MAX_LENGTH),
  product: z.string().trim().min(1).max(IMMUNIZATION_PRODUCT_MAX_LENGTH).nullable().default(null),
  administeredAt: z.iso.date(),
  nextDueAt: z.iso.date().nullable().default(null),
  reminderDaysBefore: z.number().int().min(0).max(IMMUNIZATION_REMINDER_DAYS_MAX).default(7),
  notes: z.string().trim().max(IMMUNIZATION_NOTES_MAX_LENGTH).nullable().default(null),
});
export type CreateImmunization = z.infer<typeof createImmunizationSchema>;
export type CreateImmunizationInput = z.input<typeof createImmunizationSchema>;

export const updateImmunizationSchema = z
  .object({
    kind: immunizationKindSchema,
    coreVaccineKey: coreVaccineKeySchema.nullable(),
    name: z.string().trim().min(1).max(IMMUNIZATION_NAME_MAX_LENGTH),
    product: z.string().trim().min(1).max(IMMUNIZATION_PRODUCT_MAX_LENGTH).nullable(),
    administeredAt: z.iso.date(),
    nextDueAt: z.iso.date().nullable(),
    reminderDaysBefore: z.number().int().min(0).max(IMMUNIZATION_REMINDER_DAYS_MAX),
    notes: z.string().trim().max(IMMUNIZATION_NOTES_MAX_LENGTH).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdateImmunization = z.infer<typeof updateImmunizationSchema>;

export const immunizationSchema = createImmunizationSchema.extend({
  id: z.uuid(),
  petId: z.uuid(),
  status: immunizationStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Immunization = z.infer<typeof immunizationSchema>;

export const coreVaccinationItemSchema = z
  .object({
    key: coreVaccineKeySchema,
    antigens: z.array(coreVaccineAntigenSchema).min(1),
    status: coreVaccinationStatusSchema,
    latestImmunization: immunizationSchema.nullable(),
  })
  .refine(
    (item) => (item.status === 'not_registered') === (item.latestImmunization === null),
    'not_registered requires no persisted immunization, and vice versa'
  );
export type CoreVaccinationItem = z.infer<typeof coreVaccinationItemSchema>;

export const coreVaccinationWalletSchema = z.object({
  petId: z.uuid(),
  species: speciesSchema,
  source: coreVaccineSourceSchema,
  items: z.array(coreVaccinationItemSchema).length(2),
});
export type CoreVaccinationWallet = z.infer<typeof coreVaccinationWalletSchema>;

export const immunizationCareEventSchema = z.object({
  type: z.literal('immunization_logged'),
  petId: z.uuid(),
  immunizationId: z.uuid(),
  occurredAt: z.iso.datetime(),
});
export type ImmunizationCareEvent = z.infer<typeof immunizationCareEventSchema>;

export function immunizationReminderAt(nextDueAt: string, reminderDaysBefore: number): Date {
  // Notificação é uma promessa no fuso local do tutor (09:00); status usa UTC abaixo para
  // comparar datas civis de forma estável no backend. Não unificar os dois sem mudar a UX.
  const [year, month, day] = nextDueAt.split('-').map(Number) as [number, number, number];
  const reminder = new Date(year, month - 1, day, 9);
  reminder.setDate(reminder.getDate() - reminderDaysBefore);
  return reminder;
}

export function immunizationStatusAt(
  nextDueAt: string | null,
  reminderDaysBefore: number,
  now = new Date()
): ImmunizationStatus {
  if (!nextDueAt) return 'up_to_date';
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const due = new Date(`${nextDueAt}T00:00:00.000Z`).getTime();
  if (due < today) return 'overdue';
  return due <= today + reminderDaysBefore * 86_400_000 ? 'due_soon' : 'up_to_date';
}
