import { Inject, Injectable } from '@nestjs/common';
import { and, desc, gt, isNull, lte, sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { genId } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import {
  generationCampaigns,
  type GenerationCampaignRow,
} from '../../db/schema/generation-campaigns';

export interface OpenCampaignInput {
  label: string;
  endsAt: Date;
  dailyGlobalLimit: number;
  dailyRegenerationLimit?: number | null;
  hardCapUsd: number;
  countsFrom?: Date | null;
}

export class CampaignAlreadyOpenError extends Error {
  constructor(readonly current: GenerationCampaignRow) {
    super(`já existe campanha aberta: ${current.label} (${current.id})`);
    this.name = 'CampaignAlreadyOpenError';
  }
}

@Injectable()
export class GenerationCampaignRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async active(now: Date): Promise<GenerationCampaignRow | null> {
    const rows = await this.db
      .select()
      .from(generationCampaigns)
      .where(
        and(
          lte(generationCampaigns.startsAt, now),
          gt(generationCampaigns.endsAt, now),
          isNull(generationCampaigns.closedAt),
        ),
      )
      .orderBy(desc(generationCampaigns.startsAt))
      .limit(1);
    return rows[0] ?? null;
  }

  async open(input: OpenCampaignInput, now: Date): Promise<GenerationCampaignRow> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(118)`);
      const current = await this.activeIn(tx, now);
      if (current) throw new CampaignAlreadyOpenError(current);
      const [created] = await tx
        .insert(generationCampaigns)
        .values({
          id: genId(),
          label: input.label,
          startsAt: now,
          endsAt: input.endsAt,
          dailyGlobalLimit: input.dailyGlobalLimit,
          dailyRegenerationLimit: input.dailyRegenerationLimit ?? null,
          hardCapUsd: input.hardCapUsd.toFixed(6),
          countsFrom: input.countsFrom ?? null,
        })
        .returning();
      return created!;
    });
  }

  async close(now: Date, reason: string): Promise<GenerationCampaignRow | null> {
    const current = await this.active(now);
    if (!current) return null;
    const [closed] = await this.db
      .update(generationCampaigns)
      .set({ closedAt: now, closedReason: reason, updatedAt: now })
      .where(eq(generationCampaigns.id, current.id))
      .returning();
    return closed ?? null;
  }

  private async activeIn(tx: Database, now: Date): Promise<GenerationCampaignRow | null> {
    const rows = await tx
      .select()
      .from(generationCampaigns)
      .where(
        and(
          lte(generationCampaigns.startsAt, now),
          gt(generationCampaigns.endsAt, now),
          isNull(generationCampaigns.closedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }
}
