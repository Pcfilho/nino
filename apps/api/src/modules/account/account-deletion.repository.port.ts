export const ACCOUNT_DELETION_REPOSITORY = Symbol('ACCOUNT_DELETION_REPOSITORY');

export interface AccountDeletionResult {
  storageRefs: string[];
  petsDeleted: number;
  medicalRecordsDeleted: number;
  generationJobsDeleted: number;
}

export interface AccountDeletionRepositoryPort {
  deleteAccount(userId: string): Promise<AccountDeletionResult | null>;
  clearStorageDeletions(refs: readonly string[]): Promise<void>;
  recordStorageDeletionFailure(ref: string, error: string): Promise<void>;
}
