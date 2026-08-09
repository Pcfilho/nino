import type { NewPetRow, PetRow } from '../../db/schema/pets';

export const PETS_REPOSITORY = Symbol('PETS_REPOSITORY');

export interface PetDeletionOutcome {
  storageRefs: string[];
  shared: boolean;
}

export interface PetsRepositoryPort {
  create(row: NewPetRow, userId: string): Promise<PetRow>;
  listForUser(userId: string): Promise<PetRow[]>;
  findForUser(id: string, userId: string): Promise<PetRow | null>;
  update(id: string, userId: string, patch: Partial<PetRow>): Promise<PetRow | null>;
  deletePet(id: string, userId: string): Promise<PetDeletionOutcome | null>;
}
