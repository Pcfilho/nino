import { Module } from '@nestjs/common';

import { DietsController } from './diets.controller';
import { DietsRepository } from './diets.repository';
import { DIETS_REPOSITORY } from './diets.repository.port';
import { DietsService } from './diets.service';

@Module({
  controllers: [DietsController],
  providers: [DietsService, { provide: DIETS_REPOSITORY, useClass: DietsRepository }],
})
export class DietsModule {}
