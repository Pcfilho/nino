import { Module } from '@nestjs/common';

import { PetsModule } from '../pets/pets.module';
import { NinoEvolutionController } from './nino-evolution.controller';
import { NinoEvolutionRepository } from './nino-evolution.repository';
import { NINO_EVOLUTION_REPOSITORY } from './nino-evolution.repository.port';
import { NINO_EVOLUTION_CLOCK, NinoEvolutionService } from './nino-evolution.service';

@Module({
  imports: [PetsModule],
  controllers: [NinoEvolutionController],
  providers: [
    NinoEvolutionService,
    { provide: NINO_EVOLUTION_REPOSITORY, useClass: NinoEvolutionRepository },
    { provide: NINO_EVOLUTION_CLOCK, useValue: () => new Date() },
  ],
})
export class NinoEvolutionModule {}
