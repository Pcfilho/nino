import { Module } from '@nestjs/common';

import { RecraftBalanceService } from './recraft-balance.service';

/**
 * Saldo dos fornecedores pagos que NÃO passam pelo Cloud Billing (#357). Hoje só a Recraft; o
 * lado Google já é coberto pelo budget da billing account.
 */
@Module({
  providers: [RecraftBalanceService],
  exports: [RecraftBalanceService],
})
export class ProviderBalanceModule {}
