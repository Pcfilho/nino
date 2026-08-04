import { Module } from '@nestjs/common';

import { StorageDeletionRepository } from './storage-deletion.repository';

/**
 * Só o outbox, sem a varredura.
 *
 * Existe separado porque QUEM AGENDA é sempre um módulo de negócio (geração, conta, registro
 * médico) e QUEM APAGA é a varredura, que por sua vez precisa do `STORAGE` do GenerationModule.
 * Se o agendamento morasse junto da varredura, GenerationModule e StorageRetentionModule
 * dependeriam um do outro — o ciclo seria consequência direta de misturar os dois papéis que o
 * contrato da #392 existe para separar.
 */
@Module({
  providers: [StorageDeletionRepository],
  exports: [StorageDeletionRepository],
})
export class StorageDeletionModule {}
