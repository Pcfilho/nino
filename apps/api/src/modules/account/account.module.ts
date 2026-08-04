import { Module } from '@nestjs/common';

import { GenerationModule } from '../generation/generation.module';
import { ACCOUNT_DELETION_REPOSITORY } from './account-deletion.repository.port';
import { AccountDeletionRepository } from './account-deletion.repository';
import { AccountDeletionService } from './account-deletion.service';
import { AccountController } from './account.controller';

@Module({
  imports: [GenerationModule],
  controllers: [AccountController],
  providers: [
    AccountDeletionService,
    AccountDeletionRepository,
    { provide: ACCOUNT_DELETION_REPOSITORY, useExisting: AccountDeletionRepository },
  ],
})
export class AccountModule {}
