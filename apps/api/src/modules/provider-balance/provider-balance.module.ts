import { Module } from '@nestjs/common';

import { RecraftBalanceService } from './recraft-balance.service';

@Module({
  providers: [RecraftBalanceService],
  exports: [RecraftBalanceService],
})
export class ProviderBalanceModule {}
