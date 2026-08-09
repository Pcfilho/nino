import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { STORAGE, type StoragePort } from '../generation/storage.port';
import { StorageDeletionRepository } from './storage-deletion.repository';

export interface StorageSweepReport {
  deleted: number;
  failed: number;
  unaddressable: number;
  exhausted: number;
  exhaustedTotal: number;
  anonymousJobsExpired: number;
  consumedInputsExpired: number;
  dryRun: boolean;
}

const MAX_DRAIN_BATCHES = 20;

@Injectable()
export class StorageSweepService {
  private readonly logger = new Logger(StorageSweepService.name);

  constructor(
    private readonly repo: StorageDeletionRepository,
    private readonly config: ConfigService,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  async preview(): Promise<StorageSweepReport & { pending: string[] }> {
    const maxAttempts = this.maxAttempts();
    const rows = await this.repo.peekPending(this.batchSize(), maxAttempts);
    let unaddressable = 0;
    const pending: string[] = [];
    for (const row of rows) {
      if (this.storage.canonicalRef(row.ref)) pending.push(row.ref);
      else unaddressable += 1;
    }
    const exhaustedTotal = await this.repo.countExhausted(maxAttempts);
    return {
      deleted: 0,
      failed: 0,
      unaddressable,
      exhausted: 0,
      exhaustedTotal,
      anonymousJobsExpired: 0,
      consumedInputsExpired: 0,
      dryRun: true,
      pending,
    };
  }

  async sweep(): Promise<StorageSweepReport> {
    const consumedInputsExpired = await this.expireConsumedInputs();
    const anonymousJobsExpired = await this.expireAnonymousJobs();
    const { deleted, failed, unaddressable, exhausted } = await this.drain();
    const exhaustedTotal = await this.repo.countExhausted(this.maxAttempts());

    if (exhausted > 0) {
      this.logger.error(
        { exhausted, exhaustedTotal },
        'refs de storage esgotaram as tentativas e seguem no bucket — exigem intervenção',
      );
    }
    if (unaddressable > 0) {
      this.logger.warn(
        { unaddressable, adapter: this.storage.constructor.name },
        'refs que o adapter atual não endereça — objetos NÃO foram apagados',
      );
    }
    this.logger.log(
      {
        deleted,
        failed,
        unaddressable,
        exhausted,
        exhaustedTotal,
        anonymousJobsExpired,
        consumedInputsExpired,
      },
      'storage sweep concluída',
    );
    return {
      deleted,
      failed,
      unaddressable,
      exhausted,
      exhaustedTotal,
      anonymousJobsExpired,
      consumedInputsExpired,
      dryRun: false,
    };
  }

  private async expireConsumedInputs(): Promise<number> {
    const days = this.config.get<number>('GENERATION_INPUT_RETENTION_DAYS', 7);
    const olderThan = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const { jobs } = await this.repo.expireConsumedInputs(olderThan, this.expiryBatchSize());
    return jobs;
  }

  private async expireAnonymousJobs(): Promise<number> {
    const days = this.config.get<number>('ANONYMOUS_GENERATION_RETENTION_DAYS', 30);
    const olderThan = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const { jobs } = await this.repo.expireAnonymousJobs(olderThan, this.expiryBatchSize());
    return jobs;
  }

  private async drain(): Promise<{
    deleted: number;
    failed: number;
    unaddressable: number;
    exhausted: number;
  }> {
    const maxAttempts = this.maxAttempts();
    let deletedCount = 0;
    let failed = 0;
    let unaddressable = 0;
    let exhausted = 0;

    for (let batch = 0; batch < MAX_DRAIN_BATCHES; batch += 1) {
      const rows = await this.repo.claimBatch(this.batchSize(), maxAttempts);
      if (!rows.length) break;
      const deleted: string[] = [];

      for (const row of rows) {
        const lastChance = row.attempts >= maxAttempts;
        const ref = this.storage.canonicalRef(row.ref);
        if (!ref) {
          unaddressable += 1;
          if (lastChance) exhausted += 1;
          await this.repo.recordFailure(row.ref, 'ref fora do adapter de storage atual');
          continue;
        }
        try {
          await this.storage.delete(ref);
          deleted.push(row.ref);
        } catch (error) {
          failed += 1;
          if (lastChance) exhausted += 1;
          await this.repo.recordFailure(
            row.ref,
            error instanceof Error ? error.message : String(error),
          );
        }
      }

      await this.repo.clear(deleted);
      deletedCount += deleted.length;
      if (rows.length < this.batchSize()) break;
    }

    return { deleted: deletedCount, failed, unaddressable, exhausted };
  }

  private batchSize(): number {
    return this.config.get<number>('STORAGE_SWEEP_BATCH_SIZE', 200);
  }

  private expiryBatchSize(): number {
    return this.config.get<number>('STORAGE_SWEEP_EXPIRY_BATCH_SIZE', 50);
  }

  private maxAttempts(): number {
    return this.config.get<number>('STORAGE_SWEEP_MAX_ATTEMPTS', 5);
  }
}
