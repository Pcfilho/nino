import { Inject, Injectable } from '@nestjs/common';
import { genId, type UpdateWeightEntry } from '@nino/shared';
import { and, asc, eq, exists, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import { ninoBondEvents } from '../../db/schema/nino-bond-events';
import { petMembers, pets } from '../../db/schema/pets';
import {
  weightEntries,
  type NewWeightEntryRow,
  type WeightEntryRow,
} from '../../db/schema/weights';
import type { WeightsRepositoryPort } from './weights.repository.port';

@Injectable()
export class WeightsRepository implements WeightsRepositoryPort {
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

  async create(row: NewWeightEntryRow, userId: string): Promise<WeightEntryRow | null> {
    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .select({ petId: petMembers.petId })
        .from(petMembers)
        .where(this.membership(row.petId, userId))
        .limit(1);
      if (!member) return null;
      const [created] = await tx.insert(weightEntries).values(row).returning();
      if (created) {
        const occurredAt = created.createdAt;
        await tx.insert(careEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'weight_logged',
          sourceId: created.id,
          occurredAt,
        });
        await tx.insert(ninoBondEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'weight_logged',
          sourceId: created.id,
          occurredAt,
        });
      }
      return created ?? null;
    });
  }

  async list(petId: string, userId: string): Promise<WeightEntryRow[] | null> {
    const [member] = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;
    return this.db
      .select()
      .from(weightEntries)
      .where(and(eq(weightEntries.petId, petId), isNull(weightEntries.deletedAt)))
      .orderBy(asc(weightEntries.measuredAt), asc(weightEntries.createdAt));
  }

  async find(id: string, petId: string, userId: string): Promise<WeightEntryRow | null> {
    const [row] = await this.db
      .select({ entry: weightEntries })
      .from(weightEntries)
      .innerJoin(
        petMembers,
        and(eq(petMembers.petId, weightEntries.petId), eq(petMembers.userId, userId))
      )
      .innerJoin(pets, and(eq(pets.id, weightEntries.petId), isNull(pets.deletedAt)))
      .where(
        and(
          eq(weightEntries.id, id),
          eq(weightEntries.petId, petId),
          isNull(weightEntries.deletedAt)
        )
      )
      .limit(1);
    return row?.entry ?? null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    patch: UpdateWeightEntry
  ): Promise<WeightEntryRow | null> {
    const values = {
      ...patch,
      weightKg: patch.weightKg == null ? undefined : String(patch.weightKg),
      updatedAt: new Date(),
    };
    const [updated] = await this.db
      .update(weightEntries)
      .set(values)
      .where(
        and(
          eq(weightEntries.id, id),
          eq(weightEntries.petId, petId),
          isNull(weightEntries.deletedAt),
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

  async softDelete(id: string, petId: string, userId: string): Promise<WeightEntryRow | null> {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(weightEntries)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(weightEntries.id, id),
            eq(weightEntries.petId, petId),
            isNull(weightEntries.deletedAt),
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
          .where(and(eq(careEvents.type, 'weight_logged'), eq(careEvents.sourceId, deleted.id)));
      return deleted ?? null;
    });
  }
}
