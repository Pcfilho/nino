import { Module } from '@nestjs/common';

import { StorageDeletionRepository } from './storage-deletion.repository';

@Module({
  providers: [StorageDeletionRepository],
  exports: [StorageDeletionRepository],
})
export class StorageDeletionModule {}
