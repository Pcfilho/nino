import { z } from 'zod';

/** Espécies suportadas (gato tratado igual a cão — diferencial do produto). */
export const SPECIES = ['dog', 'cat'] as const;
export const speciesSchema = z.enum(SPECIES);
export type Species = z.infer<typeof speciesSchema>;

export const PET_SIZE_CATEGORIES = ['small', 'medium', 'large'] as const;
export const petSizeCategorySchema = z.enum(PET_SIZE_CATEGORIES);
export type PetSizeCategory = z.infer<typeof petSizeCategorySchema>;

/**
 * Papel do membro do pet. v1 emite só `owner` (co-donos flat). `caretaker` e `clinic`
 * entram depois sem mudança de schema (ver ADR 0003).
 */
export const PET_MEMBER_ROLES = ['owner', 'caretaker', 'clinic'] as const;
export const petMemberRoleSchema = z.enum(PET_MEMBER_ROLES);
export type PetMemberRole = z.infer<typeof petMemberRoleSchema>;
