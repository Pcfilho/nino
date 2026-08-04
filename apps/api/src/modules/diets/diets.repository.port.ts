import type { UpdateDietPlan } from '@nino/shared';

import type { DietPlanRow, NewDietPlanRow } from '../../db/schema/diets';

export const DIETS_REPOSITORY = Symbol('DIETS_REPOSITORY');

export interface DietsRepositoryPort {
  create(row: NewDietPlanRow, userId: string): Promise<DietPlanRow | null>;
  list(petId: string, userId: string): Promise<DietPlanRow[] | null>;
  find(id: string, petId: string, userId: string): Promise<DietPlanRow | null>;
  update(
    id: string,
    petId: string,
    userId: string,
    patch: UpdateDietPlan
  ): Promise<DietPlanRow | null>;
  softDelete(id: string, petId: string, userId: string): Promise<DietPlanRow | null>;
}
