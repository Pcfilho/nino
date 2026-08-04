import { Module } from '@nestjs/common';
import { GenerationModule } from '../generation/generation.module';
import { StorageDeletionModule } from '../storage-retention/storage-deletion.module';

import { PetsController } from './pets.controller';
import { OnboardingController } from './onboarding.controller';
import { ClerkAuthGuard } from '../../auth/clerk-auth.guard';
import { PetsRepository } from './pets.repository';
import { PETS_REPOSITORY } from './pets.repository.port';
import { PetsService } from './pets.service';
import { UsersRepository } from './users.repository';

@Module({
  imports: [GenerationModule, StorageDeletionModule],
  controllers: [PetsController, OnboardingController],
  providers: [
    ClerkAuthGuard,
    PetsService,
    UsersRepository,
    { provide: PETS_REPOSITORY, useClass: PetsRepository },
  ],
  exports: [ClerkAuthGuard, PetsService, UsersRepository],
})
export class PetsModule {}
