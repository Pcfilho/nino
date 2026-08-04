// petSchema/PetSchema/isPetDetected agora vivem em @nino/shared (contrato compartilhado api+mobile).
export { petSchema, isPetDetected, PET_CONFIDENCE_MIN, type PetSchema } from '@nino/shared';

import { generationGuardErrorCodeSchema, type GenerationGuardErrorCode } from '@nino/shared';

/**
 * Traduz a razão crua da vision para um dos códigos estáveis do contrato. É a ÚNICA fronteira em
 * que esse texto é interpretado: o `reason` do provider é livre e pode conter qualquer coisa, então
 * ele nunca sai daqui — o que segue para telemetria E para o cliente é sempre um dos quatro
 * literais.
 */
export function classifyPetNotDetected(reason: string): GenerationGuardErrorCode {
  if (/blur|occlud|small/i.test(reason)) return 'guard_pet_not_identifiable';
  if (/human/i.test(reason)) return 'guard_human_subject';
  if (/multiple/i.test(reason)) return 'guard_multiple_pets';
  return 'guard_no_pet';
}

/**
 * Erro de domínio TERMINAL (não-retryável): a foto não serve, e gerar de novo com a mesma foto só
 * queimaria dinheiro. `code` é contrato de wire — chega ao cliente como `job.error` para que a
 * segunda tentativa guiada (#342) saiba o que pedir. `reason` é o texto cru e fica no servidor.
 */
export class PetNotDetectedError extends Error {
  readonly code: GenerationGuardErrorCode;
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'PetNotDetectedError';
    this.code = classifyPetNotDetected(reason);
  }
}

/** Narrowing que sobrevive a instâncias vindas de outro realm/bundle. */
export function isPetNotDetectedError(error: unknown): error is PetNotDetectedError {
  return (
    error instanceof Error &&
    error.name === 'PetNotDetectedError' &&
    generationGuardErrorCodeSchema.safeParse((error as PetNotDetectedError).code).success
  );
}
