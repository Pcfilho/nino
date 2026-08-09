import { Inject, Injectable } from '@nestjs/common';
import { genId } from '@nino/shared';
import { and, eq, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { users } from '../../db/schema/users';

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async ensureForClerk(clerkUserId: string): Promise<string> {
    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.clerkUserId, clerkUserId), isNull(users.deletedAt)))
      .limit(1);
    if (existing) return existing.id;

    await this.db
      .insert(users)
      .values({
        id: genId(),
        clerkUserId,
        email: `${clerkUserId}@pending.nino.invalid`,
      })
      .onConflictDoNothing({ target: users.clerkUserId });

    const [created] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.clerkUserId, clerkUserId), isNull(users.deletedAt)))
      .limit(1);
    if (!created) throw new Error('failed to synchronize Clerk user');
    return created.id;
  }

  async consumeSignupMiniSetEvaluation(userId: string): Promise<Date | null> {
    const evaluatedAt = new Date();
    const updated = await this.db
      .update(users)
      .set({ signupMiniSetEvaluatedAt: evaluatedAt, updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.signupMiniSetEvaluatedAt)))
      .returning({ id: users.id });
    return updated.length === 1 ? evaluatedAt : null;
  }

  async releaseSignupMiniSetEvaluation(userId: string, evaluatedAt: Date): Promise<boolean> {
    const updated = await this.db
      .update(users)
      .set({ signupMiniSetEvaluatedAt: null, updatedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.signupMiniSetEvaluatedAt, evaluatedAt)))
      .returning({ id: users.id });
    return updated.length === 1;
  }
}
