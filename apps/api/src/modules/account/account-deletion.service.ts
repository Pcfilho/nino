import { Inject, Injectable, Logger } from '@nestjs/common';

import { STORAGE, type StoragePort } from '../generation/storage.port';
import {
  ACCOUNT_DELETION_REPOSITORY,
  type AccountDeletionRepositoryPort,
} from './account-deletion.repository.port';

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    @Inject(ACCOUNT_DELETION_REPOSITORY)
    private readonly repo: AccountDeletionRepositoryPort,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  async remove(userId: string): Promise<boolean> {
    const result = await this.repo.deleteAccount(userId);
    if (!result) return false;

    await this.purge(result.storageRefs);

    this.logger.log(
      {
        petsDeleted: result.petsDeleted,
        medicalRecordsDeleted: result.medicalRecordsDeleted,
        generationJobsDeleted: result.generationJobsDeleted,
        storageObjects: result.storageRefs.length,
      },
      'account deleted',
    );
    return true;
  }

  private async purge(refs: readonly string[]): Promise<void> {
    const settled: string[] = [];
    for (const raw of refs) {
      const ref = this.storage.canonicalRef(raw);
      if (!ref) {
        this.logger.warn(
          { adapter: this.storage.constructor.name },
          'storage ref não pertence ao adapter atual; objeto NÃO foi apagado — fica para a varredura',
        );
        await this.repo.recordStorageDeletionFailure(raw, 'ref fora do adapter de storage atual');
        continue;
      }
      try {
        await this.storage.delete(ref);
        settled.push(raw);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error({ err: error }, 'storage object deletion failed; left for sweep');
        await this.repo.recordStorageDeletionFailure(raw, message);
      }
    }
    await this.repo.clearStorageDeletions(settled);
  }
}
