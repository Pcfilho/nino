import { Module } from '@nestjs/common';

import { GenerationModule } from '../generation/generation.module';
import { StorageDeletionModule } from './storage-deletion.module';
import { StorageSweepService } from './storage-sweep.service';

/**
 * Retenção e coleta de objetos (#392). Separado do módulo de conta de propósito: exclusão de pet,
 * de registro médico e expiração de geração anônima também agendam, e nenhum deles tem a ver com
 * excluir conta.
 */
@Module({
  imports: [GenerationModule, StorageDeletionModule],
  providers: [StorageSweepService],
  // Reexporta o outbox para quem já importa este módulo só para agendar.
  exports: [StorageDeletionModule, StorageSweepService],
})
export class StorageRetentionModule {}
