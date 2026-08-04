import { z } from 'zod';

import { dietPlanSchema } from './diet';
import { immunizationSchema } from './immunization';
import { medicationSchema } from './medication';
import { petProfileSchema } from './pet-profile';
import { weightEntrySchema } from './weight';

export const createPetHealthExportSchema = z.object({
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

export const petHealthExportLinkSchema = z.object({
  id: z.uuid(),
  publicUrl: z.url(),
  pdfUrl: z.url(),
  expiresAt: z.iso.datetime(),
});

export const publicPetHealthSummarySchema = z.object({
  pet: petProfileSchema,
  immunizations: z.array(immunizationSchema),
  medications: z.array(medicationSchema),
  weights: z.array(weightEntrySchema),
  diets: z.array(dietPlanSchema),
  generatedAt: z.iso.datetime(),
});

export type CreatePetHealthExport = z.infer<typeof createPetHealthExportSchema>;
export type PetHealthExportLink = z.infer<typeof petHealthExportLinkSchema>;
export type PublicPetHealthSummary = z.infer<typeof publicPetHealthSummarySchema>;
