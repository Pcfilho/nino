import { Module } from '@nestjs/common';

import { ImmunizationsModule } from '../immunizations/immunizations.module';
import { MedicationsModule } from '../medications/medications.module';
import { WeightsModule } from '../weights/weights.module';
import { DailyDigestController } from './daily-digest.controller';
import { DailyDigestService } from './daily-digest.service';

@Module({
  imports: [ImmunizationsModule, MedicationsModule, WeightsModule],
  controllers: [DailyDigestController],
  providers: [DailyDigestService],
})
export class DailyDigestModule {}
