import { Inject, Injectable } from '@nestjs/common';
import { genId } from '@nino/shared';
import { and, desc, eq, exists, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import { ninoBondEvents } from '../../db/schema/nino-bond-events';
import {
  immunizations,
  type ImmunizationRow,
  type NewImmunizationRow,
} from '../../db/schema/immunizations';
import { petMembers, pets } from '../../db/schema/pets';
import type { ImmunizationsRepositoryPort } from './immunizations.repository.port';

@Injectable()
export class ImmunizationsRepository implements ImmunizationsRepositoryPort {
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

  async create(row: NewImmunizationRow, userId: string): Promise<ImmunizationRow | null> {
    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .select({ petId: petMembers.petId })
        .from(petMembers)
        .where(this.membership(row.petId, userId))
        .limit(1);
      if (!member) return null;
      const [created] = await tx.insert(immunizations).values(row).returning();
      if (created) {
        const occurredAt = created.createdAt;
        await tx.insert(careEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'immunization_logged',
          sourceId: created.id,
          occurredAt,
        });
        await tx.insert(ninoBondEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'immunization_logged',
          sourceId: created.id,
          occurredAt,
        });
      }
      return created ?? null;
    });
  }

  async list(petId: string, userId: string): Promise<ImmunizationRow[] | null> {
    const [member] = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;
    return this.db
      .select()
      .from(immunizations)
      .where(and(eq(immunizations.petId, petId), isNull(immunizations.deletedAt)))
      .orderBy(desc(immunizations.administeredAt), desc(immunizations.createdAt));
  }

  async find(id: string, petId: string, userId: string): Promise<ImmunizationRow | null> {
    const [row] = await this.db
      .select({ immunization: immunizations })
      .from(immunizations)
      .innerJoin(
        petMembers,
        and(eq(petMembers.petId, immunizations.petId), eq(petMembers.userId, userId))
      )
      .innerJoin(pets, and(eq(pets.id, immunizations.petId), isNull(pets.deletedAt)))
      .where(
        and(
          eq(immunizations.id, id),
          eq(immunizations.petId, petId),
          isNull(immunizations.deletedAt)
        )
      )
      .limit(1);
    return row?.immunization ?? null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    patch: Partial<ImmunizationRow>
  ): Promise<ImmunizationRow | null> {
    const [updated] = await this.db
      .update(immunizations)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(immunizations.id, id),
          eq(immunizations.petId, petId),
          isNull(immunizations.deletedAt),
          exists(
            this.db
              .select({ petId: petMembers.petId })
              .from(petMembers)
              .innerJoin(pets, and(eq(pets.id, petMembers.petId), isNull(pets.deletedAt)))
              .where(and(eq(petMembers.petId, petId), eq(petMembers.userId, userId)))
          )
        )
      )
      .returning();
    return updated ?? null;
  }

  softDelete(id: string, petId: string, userId: string): Promise<ImmunizationRow | null> {
    return this.update(id, petId, userId, { deletedAt: new Date() });
  }
}
