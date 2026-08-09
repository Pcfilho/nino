import { Module } from '@nestjs/common';
import { GenerationModule } from '../generation/generation.module';
import { BillingController } from './billing.controller';
import { ENTITLEMENT_PORT } from './entitlement.port';
import { EntitlementService } from './entitlement.service';

@Module({
  imports: [GenerationModule],
  controllers: [BillingController],
  providers: [EntitlementService, { provide: ENTITLEMENT_PORT, useExisting: EntitlementService }],
  exports: [ENTITLEMENT_PORT],
})
export class BillingModule {}
