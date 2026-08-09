import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { chatMessages } from '../../db/schema/chat';
import { generationStageMetrics } from '../../db/schema/generation-jobs';

export interface SpendByPurpose {
  imageUsd: number;
  chatUsd: number;
  totalUsd: number;
  estimatedUsd: number;
  imageCalls: number;
  chatMessages: number;
}

// Serve a auditoria de fatura contra o budget de US$132/mês (#359).
@Injectable()
export class SpendRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async byPurpose(since: Date, until: Date): Promise<SpendByPurpose> {
    const [image, chat] = await Promise.all([
      this.db
        .select({
          usd: sql<string>`coalesce(sum(${generationStageMetrics.costUsd}), 0)`,
          calls: sql<number>`count(*)::int`,
          estimated: sql<string>`coalesce(sum(${generationStageMetrics.costUsd}) filter (where ${generationStageMetrics.costKind} = 'estimated'), 0)`,
        })
        .from(generationStageMetrics)
        .where(
          and(
            gte(generationStageMetrics.createdAt, since),
            lt(generationStageMetrics.createdAt, until),
          ),
        ),
      this.db
        .select({
          usd: sql<string>`coalesce(sum(${chatMessages.totalCostUsd}), 0)`,
          messages: sql<number>`count(*)::int`,
        })
        .from(chatMessages)
        .where(
          and(
            eq(chatMessages.role, 'assistant'),
            gte(chatMessages.createdAt, since),
            lt(chatMessages.createdAt, until),
          ),
        ),
    ]);

    const imageUsd = Number(image[0]?.usd ?? 0);
    const chatUsd = Number(chat[0]?.usd ?? 0);
    return {
      imageUsd,
      chatUsd,
      totalUsd: imageUsd + chatUsd,
      estimatedUsd: Number(image[0]?.estimated ?? 0),
      imageCalls: image[0]?.calls ?? 0,
      chatMessages: chat[0]?.messages ?? 0,
    };
  }
}
