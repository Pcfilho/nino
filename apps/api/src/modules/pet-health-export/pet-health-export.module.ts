import { Module } from '@nestjs/common';

import { GenerationModule } from '../generation/generation.module';
import { PetsModule } from '../pets/pets.module';
import { PetHealthExportController } from './pet-health-export.controller';
import { PetHealthExportRepository } from './pet-health-export.repository';
import { PET_HEALTH_EXPORT_REPOSITORY } from './pet-health-export.repository.port';
import { PET_HEALTH_EXPORT_CLOCK, PetHealthExportService } from './pet-health-export.service';
import { PetHealthExportThrottleGuard } from './pet-health-export-throttle.guard';

@Module({
  // `GenerationModule` entra por causa do `STORAGE`, que o serviço injeta para resolver o avatar
  // durável do pet (#522). Importar aqui quem PROVÊ é o caminho certo: reexportar o token pela
  // `PetsModule` derruba o app no boot (o Nest só deixa reexportar provider do próprio módulo), e
  // reexportar a `GenerationModule` inteira vazaria tudo o que ela exporta para os cinco módulos
  // que importam a `PetsModule`.
  imports: [PetsModule, GenerationModule],
  controllers: [PetHealthExportController],
  providers: [
    PetHealthExportService,
    PetHealthExportThrottleGuard,
    { provide: PET_HEALTH_EXPORT_REPOSITORY, useClass: PetHealthExportRepository },
    { provide: PET_HEALTH_EXPORT_CLOCK, useValue: () => new Date() },
  ],
})
export class PetHealthExportModule {}
