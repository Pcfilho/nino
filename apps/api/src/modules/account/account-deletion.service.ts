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

    // A partir daqui o banco JÁ COMMITOU: a conta não existe mais e as intenções de exclusão
    // estão duráveis no outbox. Falhar agora deixa objeto órfão no bucket — recuperável pela
    // varredura — em vez de destruir dado de quem não conseguiu se excluir.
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

  /**
   * Apaga os objetos e limpa do outbox só os que saíram de fato. O que falhar permanece lá com o
   * erro registrado — a resposta ao usuário não muda, porque a conta já foi excluída e o que
   * resta é serviço interno.
   */
  private async purge(refs: readonly string[]): Promise<void> {
    const settled: string[] = [];
    for (const raw of refs) {
      const ref = this.storage.canonicalRef(raw);
      if (!ref) {
        // Objeto que este adapter não endereça continua no bucket. Deixá-lo no outbox é
        // deliberado: tirá-lo apagaria o último rastro de algo que deveria ter morrido, e a
        // varredura é quem escala isso até virar `exhausted`.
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
