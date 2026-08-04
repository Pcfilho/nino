import { Inject, Injectable } from '@nestjs/common';
import { genId, type UpdateDietPlan } from '@nino/shared';
import { and, asc, eq, exists, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import { ninoBondEvents } from '../../db/schema/nino-bond-events';
import { dietPlans, type DietPlanRow, type NewDietPlanRow } from '../../db/schema/diets';
import { petMembers, pets } from '../../db/schema/pets';
import type { DietsRepositoryPort } from './diets.repository.port';

@Injectable()
export class DietsRepository implements DietsRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  private membership(petId: string, userId: string) {
    return and(
      eq(petMembers.petId, petId),
      eq(petMembers.userId, userId),
      exists(
        this.db
          .select({ id: pets.id })
          .from(pets)
          .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
      )
    );
  }

  async create(row: NewDietPlanRow, userId: string): Promise<DietPlanRow | null> {
    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .select({ petId: petMembers.petId })
        .from(petMembers)
        .where(this.membership(row.petId, userId))
        .limit(1);
      if (!member) return null;
      const [created] = await tx.insert(dietPlans).values(row).returning();
      if (created) {
        const occurredAt = created.createdAt;
        await tx.insert(careEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'diet_plan_saved',
          sourceId: created.id,
          occurredAt,
        });
        await tx.insert(ninoBondEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'diet_plan_saved',
          sourceId: created.id,
          occurredAt,
        });
      }
      return created ?? null;
    });
  }

  async list(petId: string, userId: string): Promise<DietPlanRow[] | null> {
    const [member] = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;
    return this.db
      .select()
      .from(dietPlans)
      .where(and(eq(dietPlans.petId, petId), isNull(dietPlans.deletedAt)))
      .orderBy(asc(dietPlans.createdAt));
  }

  async find(id: string, petId: string, userId: string): Promise<DietPlanRow | null> {
    const [row] = await this.db
      .select({ plan: dietPlans })
      .from(dietPlans)
      .innerJoin(
        petMembers,
        and(eq(petMembers.petId, dietPlans.petId), eq(petMembers.userId, userId))
      )
      .innerJoin(pets, and(eq(pets.id, dietPlans.petId), isNull(pets.deletedAt)))
      .where(and(eq(dietPlans.id, id), eq(dietPlans.petId, petId), isNull(dietPlans.deletedAt)))
      .limit(1);
    return row?.plan ?? null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    patch: UpdateDietPlan
  ): Promise<DietPlanRow | null> {
    const [updated] = await this.db
      .update(dietPlans)
      .set({
        ...patch,
        portionAmount: patch.portionAmount == null ? undefined : String(patch.portionAmount),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(dietPlans.id, id),
          eq(dietPlans.petId, petId),
          isNull(dietPlans.deletedAt),
          exists(
            this.db
              .select({ petId: petMembers.petId })
              .from(petMembers)
              .where(and(eq(petMembers.petId, petId), eq(petMembers.userId, userId)))
          ),
          exists(
            this.db
              .select({ id: pets.id })
              .from(pets)
              .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
          )
        )
      )
      .returning();
    return updated ?? null;
  }

  async softDelete(id: string, petId: string, userId: string): Promise<DietPlanRow | null> {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(dietPlans)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(dietPlans.id, id),
            eq(dietPlans.petId, petId),
            isNull(dietPlans.deletedAt),
            exists(
              this.db
                .select({ petId: petMembers.petId })
                .from(petMembers)
                .where(and(eq(petMembers.petId, petId), eq(petMembers.userId, userId)))
            ),
            exists(
              this.db
                .select({ id: pets.id })
                .from(pets)
                .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
            )
          )
        )
        .returning();
      if (deleted)
        await tx
          .delete(careEvents)
          .where(and(eq(careEvents.type, 'diet_plan_saved'), eq(careEvents.sourceId, deleted.id)));
      return deleted ?? null;
    });
  }
}
