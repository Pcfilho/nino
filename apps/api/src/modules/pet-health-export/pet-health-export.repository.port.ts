import type { PublicPetHealthSummary } from '@nino/shared';

export const PET_HEALTH_EXPORT_REPOSITORY = Symbol('PET_HEALTH_EXPORT_REPOSITORY');

export interface PetHealthExportRepositoryPort {
  createLink(input: {
    id: string;
    petId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  revokeLink(id: string, petId: string, now: Date): Promise<boolean>;
  findSummary(tokenHash: string, now: Date): Promise<PublicPetHealthSummary | null>;
}
