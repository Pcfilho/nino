export const ACCOUNT_DELETION_REPOSITORY = Symbol('ACCOUNT_DELETION_REPOSITORY');

/**
 * O que a transação de exclusão apagou, e o que ficou AGENDADO para sair do bucket.
 *
 * `storageRefs` não é "o que já foi apagado" — é a intenção durável, já gravada no outbox
 * `storage_deletions` dentro da mesma transação. O bucket é tocado só depois do commit (#392);
 * ver o comentário do schema para o porquê da ordem.
 */
export interface AccountDeletionResult {
  storageRefs: string[];
  petsDeleted: number;
  medicalRecordsDeleted: number;
  generationJobsDeleted: number;
}

export interface AccountDeletionRepositoryPort {
  /** `null` quando não há conta ativa para excluir — a transação nem chega a apagar nada. */
  deleteAccount(userId: string): Promise<AccountDeletionResult | null>;
  /** Remove do outbox as intenções já cumpridas no bucket. */
  clearStorageDeletions(refs: readonly string[]): Promise<void>;
  /** Marca tentativa falha para a varredura reprocessar sem perder o motivo. */
  recordStorageDeletionFailure(ref: string, error: string): Promise<void>;
}
