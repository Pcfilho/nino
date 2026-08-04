import { Inject, Injectable } from '@nestjs/common';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import {
  generationRatings,
  generationSetRatings,
  type NewGenerationRating,
  type NewGenerationSetRating,
} from '../../db/schema/generation-ratings';

@Injectable()
export class RatingRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async create(row: NewGenerationRating): Promise<void> {
    await this.db.insert(generationRatings).values(row);
  }

  async upsertSet(row: NewGenerationSetRating) {
    const [saved] = await this.db.insert(generationSetRatings).values(row)
      .onConflictDoUpdate({
        target: generationSetRatings.jobId,
        set: {
          samePet: row.samePet,
          anonSessionId: row.anonSessionId,
          updatedAt: new Date(),
        },
      })
      .returning();
    if (!saved) throw new Error('set rating was not persisted');
    return saved;
  }
}
