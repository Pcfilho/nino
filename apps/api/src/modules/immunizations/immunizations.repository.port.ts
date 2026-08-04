import type { ImmunizationRow, NewImmunizationRow } from '../../db/schema/immunizations';

export const IMMUNIZATIONS_REPOSITORY = Symbol('IMMUNIZATIONS_REPOSITORY');

export interface ImmunizationsRepositoryPort {
  create(row: NewImmunizationRow, userId: string): Promise<ImmunizationRow | null>;
  list(petId: string, userId: string): Promise<ImmunizationRow[] | null>;
  find(id: string, petId: string, userId: string): Promise<ImmunizationRow | null>;
  update(
    id: string,
    petId: string,
    userId: string,
    patch: Partial<ImmunizationRow>
  ): Promise<ImmunizationRow | null>;
  softDelete(id: string, petId: string, userId: string): Promise<ImmunizationRow | null>;
}
