import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { fetchRecraftCredits } from '../../lib/recraft';

export interface RecraftBalance {
  credits: number | null;
  checkedAt: Date | null;
  low: boolean;
  error: string | null;
}

@Injectable()
export class RecraftBalanceService {
  private readonly logger = new Logger(RecraftBalanceService.name);
  private last: RecraftBalance = { credits: null, checkedAt: null, low: false, error: null };
  private inFlight: Promise<RecraftBalance> | null = null;

  constructor(private readonly config: ConfigService) {}

  snapshot(): RecraftBalance {
    return { ...this.last };
  }

  async refreshIfStale(): Promise<RecraftBalance> {
    if (this.config.get<string>('GENERATION_MODE') !== 'real') return this.snapshot();
    const ttlMs = this.config.get<number>('RECRAFT_BALANCE_TTL_MS', 15 * 60_000);
    const fresh = this.last.checkedAt && Date.now() - this.last.checkedAt.getTime() < ttlMs;
    if (fresh) return this.snapshot();
    this.inFlight ??= this.read().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async read(): Promise<RecraftBalance> {
    const threshold = this.config.get<number>('RECRAFT_LOW_BALANCE_THRESHOLD', 200);
    try {
      const credits = await fetchRecraftCredits();
      const low = credits < threshold;
      this.last = { credits, checkedAt: new Date(), low, error: null };
      if (low) {
        this.logger.error(
          { credits, threshold },
          'saldo da Recraft abaixo do piso — recarregue antes que o cutout comece a falhar',
        );
      } else {
        this.logger.log({ credits }, 'saldo da Recraft verificado');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.last = { ...this.last, error: message };
      this.logger.warn({ err: error }, 'não foi possível ler o saldo da Recraft');
    }
    return this.snapshot();
  }
}
