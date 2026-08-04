import { Module } from '@nestjs/common';

import { GenerationModule } from '../generation/generation.module';
import { StorageRetentionModule } from '../storage-retention/storage-retention.module';
import { MedicalRecordsController } from './medical-records.controller';
import { MedicalRecordsRepository } from './medical-records.repository';
import { MEDICAL_RECORDS_REPOSITORY } from './medical-records.repository.port';
import { MedicalRecordsService } from './medical-records.service';

@Module({
  imports: [GenerationModule, StorageRetentionModule],
  controllers: [MedicalRecordsController],
  providers: [
    MedicalRecordsService,
    { provide: MEDICAL_RECORDS_REPOSITORY, useClass: MedicalRecordsRepository },
  ],
})
export class MedicalRecordsModule {}
