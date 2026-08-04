import { Module } from '@nestjs/common';
import { PetsModule } from '../pets/pets.module';
import { MedicationsController } from './medications.controller';
import { MedicationsRepository } from './medications.repository';
import { MEDICATIONS_REPOSITORY } from './medications.repository.port';
import { MedicationsService } from './medications.service';
@Module({
  imports: [PetsModule],
  controllers: [MedicationsController],
  providers: [
    MedicationsService,
    { provide: MEDICATIONS_REPOSITORY, useClass: MedicationsRepository },
  ],
  exports: [MedicationsService],
})
export class MedicationsModule {}
