import { Controller, Get, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../db/drizzle.module';
import { CurrentRequestId } from '../http/request-id';
import { Public } from '../auth/public.decorator';
import { RecraftBalanceService } from '../modules/provider-balance/recraft-balance.service';

@Controller('health')
@Public()
export class HealthController {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly recraftBalance: RecraftBalanceService,
  ) {}

  // Boot do Nest + correlação com o mesmo requestId do pino.
  @Get()
  check(@CurrentRequestId() requestId: string) {
    return { status: 'ok', service: 'nino-api', requestId };
  }

  // Prova o caminho api↔Postgres (DRIZZLE injetado faz query real).
  @Get('db')
  async dbCheck() {
    const r = await this.db.execute(sql`select 1 as ok`);
    return { status: 'ok', db: r.rows?.[0] ?? null };
  }

  /**
   * Saldo dos fornecedores pagos fora do Cloud Billing (#357). Rota SEPARADA de propósito: o
   * `/health` é batido por uptime check a cada poucos segundos, e a instabilidade de um terceiro
   * não pode derrubar o sinal de vida do serviço inteiro.
   *
   * `status` é sempre `ok` quando a API responde — saldo baixo é `low: true`, não serviço morto.
   * Quem transforma isso em alerta é uma alert policy no Cloud Logging sobre o `error` que o
   * serviço já emite, do mesmo jeito que o budget do Cloud Billing cobre o lado Google.
   */
  @Get('providers')
  async providersCheck() {
    const recraft = await this.recraftBalance.refreshIfStale();
    return { status: 'ok', recraft };
  }
}
