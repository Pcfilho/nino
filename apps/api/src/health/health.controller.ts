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

  @Get()
  check(@CurrentRequestId() requestId: string) {
    return { status: 'ok', service: 'nino-api', requestId };
  }

  @Get('db')
  async dbCheck() {
    const r = await this.db.execute(sql`select 1 as ok`);
    return { status: 'ok', db: r.rows?.[0] ?? null };
  }

  @Get('providers')
  async providersCheck() {
    const recraft = await this.recraftBalance.refreshIfStale();
    return { status: 'ok', recraft };
  }
}
