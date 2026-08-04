import { Module } from '@nestjs/common';

import { SpendRepository } from './spend.repository';

/** Atribuição de gasto por finalidade (#359). Sem rota HTTP: consumido pelo script `spend:report`. */
@Module({
  providers: [SpendRepository],
  exports: [SpendRepository],
})
export class SpendModule {}
