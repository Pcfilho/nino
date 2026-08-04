import { z } from 'zod';

// Schema da visão (foto → identidade do pet). Contrato COMPARTILHADO: api (pipeline de geração) e
// mobile (rig do mascote). Identidade nullable: o guard trava quando petDetected=false.
export const petSchema = z.object({
  petDetected: z.boolean(),
  confidence: z.number().min(0).max(1),
  rejectionReason: z.string().nullable().default(null),
  multiplePets: z.boolean().default(false),
  species: z.enum(['dog', 'cat']).nullable().default(null),
  breedGuess: z.string().nullable().default(null),
  baseColor: z.string().nullable().default(null),
  pattern: z.string().nullable().default(null),
  markings: z.array(z.object({ desc: z.string(), location: z.string() })).default([]),
  eyeColor: z.string().nullable().default(null),
  earType: z.string().nullable().default(null),
  coatLength: z.string().nullable().default(null),
  faceShape: z.string().nullable().default(null),
  distinguishingFeatures: z.array(z.string()).default([]),
  traits: z.array(z.string()).default([]),
});
export type PetSchema = z.infer<typeof petSchema>;

// Threshold conservador — abaixo disso o guard trava (não inventa pet).
export const PET_CONFIDENCE_MIN = 0.55;
export function isPetDetected(schema: PetSchema): boolean {
  return schema.petDetected && schema.confidence >= PET_CONFIDENCE_MIN;
}
