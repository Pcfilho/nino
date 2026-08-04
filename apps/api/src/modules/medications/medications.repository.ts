import { Inject, Injectable } from '@nestjs/common';
import { genId } from '@nino/shared';
import { and, eq, exists, gte, isNull, lt } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import { ninoBondEvents } from '../../db/schema/nino-bond-events';
import {
  medicationDoses,
  medications,
  type MedicationRow,
  type NewMedicationRow,
} from '../../db/schema/medications';
import { petMembers, pets } from '../../db/schema/pets';
import type { MedicationsRepositoryPort } from './medications.repository.port';

@Injectable()
export class MedicationsRepository implements MedicationsRepositoryPort {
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
  async create(row: NewMedicationRow, userId: string) {
    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .select({ id: petMembers.petId })
        .from(petMembers)
        .where(this.membership(row.petId, userId))
        .limit(1);
      if (!member) return null;
      const [created] = await tx.insert(medications).values(row).returning();
      return created ?? null;
    });
  }
  async list(petId: string, userId: string) {
    const [member] = await this.db
      .select({ id: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;
    return this.db
      .select()
      .from(medications)
      .where(and(eq(medications.petId, petId), isNull(medications.deletedAt)));
  }
  async find(id: string, petId: string, userId: string) {
    const [row] = await this.db
      .select({ medication: medications })
      .from(medications)
      .innerJoin(
        petMembers,
        and(eq(petMembers.petId, medications.petId), eq(petMembers.userId, userId))
      )
      .innerJoin(pets, and(eq(pets.id, medications.petId), isNull(pets.deletedAt)))
      .where(
        and(eq(medications.id, id), eq(medications.petId, petId), isNull(medications.deletedAt))
      )
      .limit(1);
    return row?.medication ?? null;
  }
  async update(id: string, petId: string, userId: string, patch: Partial<MedicationRow>) {
    const [row] = await this.db
      .update(medications)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(medications.id, id),
          eq(medications.petId, petId),
          isNull(medications.deletedAt),
          exists(
            this.db
              .select({ id: petMembers.petId })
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
    return row ?? null;
  }
  softDelete(id: string, petId: string, userId: string) {
    return this.update(id, petId, userId, { deletedAt: new Date() });
  }
  async doses(petId: string, userId: string, from: Date, to: Date) {
    const [member] = await this.db
      .select({ id: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;
    return this.db
      .select({ dose: medicationDoses })
      .from(medicationDoses)
      .innerJoin(medications, eq(medications.id, medicationDoses.medicationId))
      .where(
        and(
          eq(medications.petId, petId),
          gte(medicationDoses.scheduledAt, from),
          lt(medicationDoses.scheduledAt, to)
        )
      )
      .then((rows) => rows.map(({ dose }) => dose));
  }
  async confirmDose(input: {
    id: string;
    medicationId: string;
    petId: string;
    scheduledAt: Date;
    status: 'given' | 'missed';
    confirmedBy: string;
  }) {
    return this.db.transaction(async (tx) => {
      const [medication] = await tx
        .select({ id: medications.id })
        .from(medications)
        .innerJoin(
          petMembers,
          and(eq(petMembers.petId, medications.petId), eq(petMembers.userId, input.confirmedBy))
        )
        .where(
          and(
            eq(medications.id, input.medicationId),
            eq(medications.petId, input.petId),
            isNull(medications.deletedAt)
          )
        )
        .limit(1);
      if (!medication) return null;
      const now = new Date();
      const [dose] = await tx
        .insert(medicationDoses)
        .values({
          id: input.id,
          medicationId: input.medicationId,
          scheduledAt: input.scheduledAt,
          status: input.status,
          confirmedAt: now,
          confirmedBy: input.confirmedBy,
        })
        .onConflictDoUpdate({
          target: [medicationDoses.medicationId, medicationDoses.scheduledAt],
          set: { status: input.status, confirmedAt: now, confirmedBy: input.confirmedBy },
        })
        .returning();
      if (dose && input.status === 'given')
        await tx
          .insert(careEvents)
          .values({
            id: genId(),
            petId: input.petId,
            type: 'medication_dose_given',
            sourceId: dose.id,
            occurredAt: dose.confirmedAt,
          })
          .onConflictDoNothing();
      if (dose && input.status === 'given')
        await tx
          .insert(ninoBondEvents)
          .values({
            id: genId(),
            petId: input.petId,
            type: 'medication_dose_given',
            sourceId: dose.id,
            occurredAt: dose.confirmedAt,
          })
          .onConflictDoNothing();
      if (dose && input.status === 'missed')
        await tx
          .delete(careEvents)
          .where(
            and(eq(careEvents.type, 'medication_dose_given'), eq(careEvents.sourceId, dose.id))
          );
      return dose ?? null;
    });
  }
}
