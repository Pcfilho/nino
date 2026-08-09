import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { genId } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { generationJobs } from '../../db/schema/generation-jobs';
import { pets } from '../../db/schema/pets';
import { isJobInputStorageRef } from '../generation/storage.port';
import {
  storageDeletions,
  type StorageDeletionReason,
  type StorageDeletionRow,
} from '../../db/schema/storage-deletions';

type ExpiringJob = {
  id: string;
  inputPhotoRef: string;
  result: { portraitUrl: string; portraits?: { url: string }[]; bustUrl?: string } | null;
};

@Injectable()
export class StorageDeletionRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async schedule(
    refs: readonly string[],
    reason: StorageDeletionReason,
    tx: Database = this.db,
  ): Promise<number> {
    const unique = [...new Set(refs.filter(Boolean))];
    if (!unique.length) return 0;
    const inserted = await tx
      .insert(storageDeletions)
      .values(unique.map((ref) => ({ id: genId(), ref, reason })))
      .onConflictDoNothing({ target: storageDeletions.ref })
      .returning({ ref: storageDeletions.ref });
    return inserted.length;
  }

  async claimBatch(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    return this.db
      .update(storageDeletions)
      .set({ attempts: sql`${storageDeletions.attempts} + 1`, lastAttemptAt: new Date() })
      .where(
        sql`${storageDeletions.id} in (
          select ${storageDeletions.id} from ${storageDeletions}
          where ${storageDeletions.attempts} < ${maxAttempts}
            and (
              ${storageDeletions.lastAttemptAt} is null
              or ${storageDeletions.lastAttemptAt} < now() - (interval '1 minute' * power(4, ${storageDeletions.attempts}))
            )
          order by ${storageDeletions.createdAt} asc
          limit ${limit}
          for update skip locked
        )`,
      )
      .returning();
  }

  async peekPending(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    return this.db
      .select()
      .from(storageDeletions)
      .where(lt(storageDeletions.attempts, maxAttempts))
      .orderBy(asc(storageDeletions.createdAt))
      .limit(limit);
  }

  async clear(refs: readonly string[]): Promise<void> {
    if (!refs.length) return;
    await this.db.delete(storageDeletions).where(inArray(storageDeletions.ref, [...refs]));
  }

  async recordFailure(ref: string, error: string): Promise<void> {
    await this.db
      .update(storageDeletions)
      .set({ lastError: error.slice(0, 500) })
      .where(eq(storageDeletions.ref, ref));
  }

  async countExhausted(maxAttempts: number): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(storageDeletions)
      .where(sql`${storageDeletions.attempts} >= ${maxAttempts}`);
    return row?.count ?? 0;
  }

  async expireConsumedInputs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const consumed = await tx
        .select({ id: generationJobs.id, inputPhotoRef: generationJobs.inputPhotoRef })
        .from(generationJobs)
        .where(
          and(
            inArray(generationJobs.status, ['done', 'failed']),
            isNull(generationJobs.inputDiscardedAt),
            lt(generationJobs.updatedAt, olderThan),
          ),
        )
        .orderBy(asc(generationJobs.updatedAt))
        .limit(limit)
        .for('update', { skipLocked: true });
      if (!consumed.length) return { refs: [], jobs: 0 };

      const refs = new Set<string>();
      for (const job of consumed) {
        if (isJobInputStorageRef(job.inputPhotoRef, job.id)) refs.add(job.inputPhotoRef);
      }

      const scheduled = [...refs];
      await this.schedule(scheduled, 'generation_input_consumed', tx);
      await tx
        .update(generationJobs)
        .set({ inputDiscardedAt: new Date() })
        .where(inArray(generationJobs.id, consumed.map((job) => job.id)));
      return { refs: scheduled, jobs: consumed.length };
    });
  }

  async expireAnonymousJobs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const expired = await tx
        .select({
          id: generationJobs.id,
          inputPhotoRef: generationJobs.inputPhotoRef,
          result: generationJobs.result,
        })
        .from(generationJobs)
        .where(
          and(
            isNull(generationJobs.requestedBy),
            isNull(generationJobs.petId),
            lt(generationJobs.createdAt, olderThan),
            sql`not exists (
              select 1 from ${pets}
              where ${pets.deletedAt} is null
                and ${pets.avatarUri} is not null
                and ${pets.avatarUri} = ${generationJobs.result}->>'portraitUrl'
            )`,
          ),
        )
        .orderBy(asc(generationJobs.createdAt))
        .limit(limit)
        .for('update', { skipLocked: true });
      if (!expired.length) return { refs: [], jobs: 0 };

      const refs = this.collectJobRefs(expired);
      const scheduled = [...refs];
      await this.schedule(scheduled, 'anonymous_job_expired', tx);
      await tx.delete(generationJobs).where(
        inArray(generationJobs.id, expired.map((job) => job.id)),
      );
      return { refs: scheduled, jobs: expired.length };
    });
  }

  private collectJobRefs(jobs: readonly ExpiringJob[]): Set<string> {
    const refs = new Set<string>();
    for (const job of jobs) {
      if (isJobInputStorageRef(job.inputPhotoRef, job.id)) refs.add(job.inputPhotoRef);
      if (job.result?.portraitUrl) refs.add(job.result.portraitUrl);
      if (job.result?.bustUrl) refs.add(job.result.bustUrl);
      for (const portrait of job.result?.portraits ?? []) refs.add(portrait.url);
    }
    return refs;
  }
}
