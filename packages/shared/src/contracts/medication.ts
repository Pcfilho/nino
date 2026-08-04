import { z } from 'zod';

// #404 (regra 8, mesma amarração schema↔UI do `WEIGHT_NOTES_MAX_LENGTH` em weight.ts): a tela de
// medicação valida contra este MESMO schema em vez de reimplementar limite/faixa — os valores só
// mudam de forma (literal → constante nomeada), não de valor.
export const MEDICATION_NAME_MAX_LENGTH = 120;
export const MEDICATION_DOSAGE_MAX_LENGTH = 120;
export const MEDICATION_INSTRUCTIONS_MAX_LENGTH = 500;
// A UI usa estes dois pra desabilitar "adicionar"/"remover" horário nos limites exatos que o
// `.min()`/`.max()` abaixo já impõem — sem isso o tutor só descobre o limite no erro do submit.
export const MEDICATION_TIMES_MIN = 1;
export const MEDICATION_TIMES_MAX = 8;

export const medicationTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const medicationInputSchema = z.object({
  name: z.string().trim().min(1).max(MEDICATION_NAME_MAX_LENGTH),
  dosage: z.string().trim().min(1).max(MEDICATION_DOSAGE_MAX_LENGTH),
  times: z
    .array(medicationTimeSchema)
    .min(MEDICATION_TIMES_MIN)
    .max(MEDICATION_TIMES_MAX)
    .refine((times) => new Set(times).size === times.length, { message: 'times must be unique' }),
  startsAt: z.iso.date(),
  endsAt: z.iso.date().nullable().default(null),
  instructions: z.string().trim().max(MEDICATION_INSTRUCTIONS_MAX_LENGTH).nullable().default(null),
  active: z.boolean().default(true),
});

export const createMedicationSchema = medicationInputSchema.refine(
  (value) => !value.endsAt || value.endsAt >= value.startsAt,
  {
    message: 'endsAt must not be before startsAt',
    path: ['endsAt'],
  }
);
export type CreateMedication = z.infer<typeof createMedicationSchema>;
export type CreateMedicationInput = z.input<typeof createMedicationSchema>;

export const updateMedicationSchema = z
  .object({
    name: medicationInputSchema.shape.name,
    dosage: medicationInputSchema.shape.dosage,
    times: medicationInputSchema.shape.times,
    startsAt: medicationInputSchema.shape.startsAt,
    endsAt: z.iso.date().nullable(),
    instructions: z.string().trim().max(500).nullable(),
    active: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdateMedication = z.infer<typeof updateMedicationSchema>;

export const medicationSchema = createMedicationSchema.extend({
  id: z.uuid(),
  petId: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Medication = z.infer<typeof medicationSchema>;

export const DOSE_STATUSES = ['pending', 'given', 'missed'] as const;
export const doseStatusSchema = z.enum(DOSE_STATUSES);
export type DoseStatus = z.infer<typeof doseStatusSchema>;

export const confirmMedicationDoseSchema = z.object({
  scheduledAt: z.iso.datetime(),
  status: z.enum(['given', 'missed']),
  timezoneOffsetMinutes: z.number().int().min(-840).max(840).default(0),
});
export type ConfirmMedicationDose = z.infer<typeof confirmMedicationDoseSchema>;

export const medicationAgendaQuerySchema = z.object({
  date: z.iso.date(),
  timezoneOffsetMinutes: z.coerce.number().int().min(-840).max(840).default(0),
});

export const medicationDoseSchema = z.object({
  id: z.uuid().nullable(),
  medicationId: z.uuid(),
  petId: z.uuid(),
  medicationName: z.string(),
  dosage: z.string(),
  scheduledAt: z.iso.datetime(),
  status: doseStatusSchema,
  confirmedAt: z.iso.datetime().nullable(),
});
export type MedicationDose = z.infer<typeof medicationDoseSchema>;

export const medicationCareEventSchema = z.object({
  type: z.literal('medication_dose_given'),
  petId: z.uuid(),
  doseId: z.uuid(),
  occurredAt: z.iso.datetime(),
});
export type MedicationCareEvent = z.infer<typeof medicationCareEventSchema>;

export function medicationTimesForDate(
  medication: Pick<Medication, 'active' | 'startsAt' | 'endsAt' | 'times'>,
  date: string,
  timezoneOffsetMinutes = 0
): string[] {
  if (
    !medication.active ||
    date < medication.startsAt ||
    (medication.endsAt && date > medication.endsAt)
  )
    return [];
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return [...medication.times].sort().map((time) => {
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    return new Date(
      Date.UTC(year, month - 1, day, hour, minute) + timezoneOffsetMinutes * 60_000
    ).toISOString();
  });
}
