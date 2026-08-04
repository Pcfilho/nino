import { Module } from '@nestjs/common';
import { GenerationModule } from '../generation/generation.module';
import { BillingController } from './billing.controller';
import { ENTITLEMENT_PORT } from './entitlement.port';
import { EntitlementService } from './entitlement.service';

@Module({
  // GenerationModule entra porque um evento `pro` server-authoritative dispara o set completo
  // (#111) — a `EntitlementService` chama `GenerationService.enqueueFullExpressionSets` depois de
  // persistir o entitlement. Sem ciclo: `GenerationModule` não importa `BillingModule` de volta.
  imports: [GenerationModule],
  controllers: [BillingController],
  providers: [EntitlementService, { provide: ENTITLEMENT_PORT, useExisting: EntitlementService }],
  exports: [ENTITLEMENT_PORT],
})
export class BillingModule {}
