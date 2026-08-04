import { z } from 'zod';

import { immunizationStatusSchema } from './immunization';

export const dailyDigestQuerySchema = z.object({
  date: z.iso.date(),
  timezoneOffsetMinutes: z.coerce.number().int().min(-840).max(840).default(0),
});
export type DailyDigestQuery = z.infer<typeof dailyDigestQuerySchema>;

const medicationDigestItemSchema = z.object({
  id: z.string(),
  kind: z.literal('medication'),
  medicationId: z.uuid(),
  medicationName: z.string(),
  dosage: z.string(),
  scheduledAt: z.iso.datetime(),
});

const immunizationDigestItemSchema = z.object({
  id: z.string(),
  kind: z.literal('immunization'),
  immunizationId: z.uuid(),
  name: z.string(),
  nextDueAt: z.iso.date(),
  status: immunizationStatusSchema.extract(['due_soon', 'overdue']),
});

const weightDigestItemSchema = z.object({
  id: z.literal('weight:weekly'),
  kind: z.literal('weight'),
  lastMeasuredAt: z.iso.date().nullable(),
});

export const dailyDigestItemSchema = z.discriminatedUnion('kind', [
  medicationDigestItemSchema,
  immunizationDigestItemSchema,
  weightDigestItemSchema,
]);
export type DailyDigestItem = z.infer<typeof dailyDigestItemSchema>;

export const dailyDigestSchema = z.object({
  petId: z.uuid(),
  date: z.iso.date(),
  state: z.enum(['empty', 'pending', 'complete']),
  items: z.array(dailyDigestItemSchema),
});
export type DailyDigest = z.infer<typeof dailyDigestSchema>;
