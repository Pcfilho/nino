import { z } from 'zod';

import { petSizeCategorySchema, speciesSchema } from '../domain';
import type { PetSchema } from './pet';

export const PET_SEXES = ['m', 'f'] as const;
export const petSexSchema = z.enum(PET_SEXES);
export type PetSex = z.infer<typeof petSexSchema>;

const uriValueSchema = z.string().trim().min(1).nullable();
const nullableUriSchema = uriValueSchema.default(null);

// #404 (regra 6/8): amarração schema↔UI, mesmo padrão de `IMMUNIZATION_NAME_MAX_LENGTH` /
// `MEDICATION_NAME_MAX_LENGTH` — a tela de perfil do pet importa estas constantes pro `maxLength`
// dos `TextInput`, em vez de repetir os números soltos num segundo lugar.
export const PET_NAME_MAX_LENGTH = 80;
export const PET_BREED_MAX_LENGTH = 120;
export const PET_BASE_COLOR_MAX_LENGTH = 80;

export const createPetProfileSchema = z.object({
  name: z.string().trim().min(1).max(PET_NAME_MAX_LENGTH),
  species: speciesSchema,
  sizeCategory: petSizeCategorySchema.nullable().default(null),
  breed: z.string().trim().min(1).max(PET_BREED_MAX_LENGTH).nullable().default(null),
  baseColor: z.string().trim().min(1).max(PET_BASE_COLOR_MAX_LENGTH).nullable().default(null),
  birthdate: z.iso.date().nullable().default(null),
  birthdateIsEstimated: z.boolean().default(false),
  sex: petSexSchema.nullable().default(null),
  neutered: z.boolean().nullable().default(null),
  photoUri: nullableUriSchema,
  avatarUri: nullableUriSchema,
});
export type CreatePetProfile = z.infer<typeof createPetProfileSchema>;
export type CreatePetProfileInput = z.input<typeof createPetProfileSchema>;

export const updatePetProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(PET_NAME_MAX_LENGTH),
    species: speciesSchema,
    sizeCategory: petSizeCategorySchema.nullable(),
    breed: z.string().trim().min(1).max(PET_BREED_MAX_LENGTH).nullable(),
    baseColor: z.string().trim().min(1).max(PET_BASE_COLOR_MAX_LENGTH).nullable(),
    birthdate: z.iso.date().nullable(),
    birthdateIsEstimated: z.boolean(),
    sex: petSexSchema.nullable(),
    neutered: z.boolean().nullable(),
    photoUri: uriValueSchema,
    avatarUri: uriValueSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'at least one field is required' });
export type UpdatePetProfile = z.infer<typeof updatePetProfileSchema>;

export const petProfileSchema = createPetProfileSchema.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PetProfile = z.infer<typeof petProfileSchema>;

/** Ponte explícita da visão do M3 para a identidade persistida do M5. */
export function petIdentityFromVision(
  vision: Pick<PetSchema, 'species' | 'breedGuess' | 'baseColor'>
): Pick<CreatePetProfile, 'species' | 'breed' | 'baseColor'> | null {
  if (!vision.species) return null;
  return {
    species: vision.species,
    breed: vision.breedGuess,
    baseColor: vision.baseColor,
  };
}
