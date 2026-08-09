export { petSchema, isPetDetected, PET_CONFIDENCE_MIN, type PetSchema } from '@nino/shared';

import { generationGuardErrorCodeSchema, type GenerationGuardErrorCode } from '@nino/shared';

export function classifyPetNotDetected(reason: string): GenerationGuardErrorCode {
  if (/blur|occlud|small/i.test(reason)) return 'guard_pet_not_identifiable';
  if (/human/i.test(reason)) return 'guard_human_subject';
  if (/multiple/i.test(reason)) return 'guard_multiple_pets';
  return 'guard_no_pet';
}

export class PetNotDetectedError extends Error {
  readonly code: GenerationGuardErrorCode;
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'PetNotDetectedError';
    this.code = classifyPetNotDetected(reason);
  }
}

export function isPetNotDetectedError(error: unknown): error is PetNotDetectedError {
  return (
    error instanceof Error &&
    error.name === 'PetNotDetectedError' &&
    generationGuardErrorCodeSchema.safeParse((error as PetNotDetectedError).code).success
  );
}
