import type { UpdateWeightEntry } from '@nino/shared';

import type { NewWeightEntryRow, WeightEntryRow } from '../../db/schema/weights';

export const WEIGHTS_REPOSITORY = Symbol('WEIGHTS_REPOSITORY');

export interface WeightsRepositoryPort {
  create(row: NewWeightEntryRow, userId: string): Promise<WeightEntryRow | null>;
  list(petId: string, userId: string): Promise<WeightEntryRow[] | null>;
  find(id: string, petId: string, userId: string): Promise<WeightEntryRow | null>;
  update(
    id: string,
    petId: string,
    userId: string,
    patch: UpdateWeightEntry
  ): Promise<WeightEntryRow | null>;
  softDelete(id: string, petId: string, userId: string): Promise<WeightEntryRow | null>;
}
