import { Module } from '@nestjs/common';

import { GenerationModule } from '../generation/generation.module';
import { StorageDeletionModule } from './storage-deletion.module';
import { StorageSweepService } from './storage-sweep.service';

@Module({
  imports: [GenerationModule, StorageDeletionModule],
  providers: [StorageSweepService],
  exports: [StorageDeletionModule, StorageSweepService],
})
export class StorageRetentionModule {}
