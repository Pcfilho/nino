import type { NinoCareType } from '@nino/shared';

export const NINO_EVOLUTION_REPOSITORY = Symbol('NINO_EVOLUTION_REPOSITORY');

export interface NinoEvolutionRepositoryPort {
  listBondEvents(petId: string): Promise<Array<{ type: NinoCareType; occurredAt: Date }>>;
}
