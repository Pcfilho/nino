import { Module } from '@nestjs/common';

import { PetsModule } from '../pets/pets.module';
import { ImmunizationsController } from './immunizations.controller';
import { ImmunizationsRepository } from './immunizations.repository';
import { IMMUNIZATIONS_REPOSITORY } from './immunizations.repository.port';
import { IMMUNIZATION_CLOCK, ImmunizationsService } from './immunizations.service';

@Module({
  imports: [PetsModule],
  controllers: [ImmunizationsController],
  providers: [
    ImmunizationsService,
    { provide: IMMUNIZATIONS_REPOSITORY, useClass: ImmunizationsRepository },
    { provide: IMMUNIZATION_CLOCK, useValue: () => new Date() },
  ],
  exports: [ImmunizationsService],
})
export class ImmunizationsModule {}
