import { Module } from '@nestjs/common';

import { WeightsController } from './weights.controller';
import { WeightsRepository } from './weights.repository';
import { WEIGHTS_REPOSITORY } from './weights.repository.port';
import { WeightsService } from './weights.service';

@Module({
  controllers: [WeightsController],
  providers: [WeightsService, { provide: WEIGHTS_REPOSITORY, useClass: WeightsRepository }],
  exports: [WeightsService],
})
export class WeightsModule {}
