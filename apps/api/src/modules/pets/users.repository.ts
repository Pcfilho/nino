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
        // O webhook Clerk substitui este endereço técnico pelos dados canônicos do usuário.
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

  /**
   * Atomically consumes the one-off onboarding evaluation. The caller intentionally does this
   * before enqueuing: a failed evaluation is not retried automatically and can never turn an
   * authenticated request into an unbounded generation trigger.
   *
   * Devolve o instante gravado (ou `null` se já estava consumido). O instante é o que permite
   * desfazer EXATAMENTE esta escrita depois — ver `releaseSignupMiniSetEvaluation` (#457).
   */
  async consumeSignupMiniSetEvaluation(userId: string): Promise<Date | null> {
    const evaluatedAt = new Date();
    const updated = await this.db
      .update(users)
      .set({ signupMiniSetEvaluatedAt: evaluatedAt, updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.signupMiniSetEvaluatedAt)))
      .returning({ id: users.id });
    return updated.length === 1 ? evaluatedAt : null;
  }

  /**
   * Desfaz o consumo do marcador quando a avaliação não rendeu geração nenhuma (#457).
   *
   * O `WHERE` casa o timestamp, não só o usuário: isto é um ROLLBACK da própria escrita desta
   * requisição, nunca um "zerar o marcador de quem for". Sem essa condição, uma chamada
   * concorrente que consumisse no meio do caminho teria o presente dela apagado por esta aqui.
   *
   * Continua sem virar gatilho ilimitado de geração: o release só acontece quando ZERO jobs foram
   * criados, então repetir a rota com pet inelegível repete zero geração.
   */
  async releaseSignupMiniSetEvaluation(userId: string, evaluatedAt: Date): Promise<boolean> {
    const updated = await this.db
      .update(users)
      .set({ signupMiniSetEvaluatedAt: null, updatedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.signupMiniSetEvaluatedAt, evaluatedAt)))
      .returning({ id: users.id });
    return updated.length === 1;
  }
}
