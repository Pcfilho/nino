import { Module } from '@nestjs/common';

import { SpendRepository } from './spend.repository';

@Module({
  providers: [SpendRepository],
  exports: [SpendRepository],
})
export class SpendModule {}
