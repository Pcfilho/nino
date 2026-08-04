import { Inject, Injectable } from '@nestjs/common';
import { immunizationStatusAt, type PublicPetHealthSummary } from '@nino/shared';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { dietPlans } from '../../db/schema/diets';
import { immunizations } from '../../db/schema/immunizations';
import { medications } from '../../db/schema/medications';
import { petShareLinks } from '../../db/schema/pet-share-links';
import { pets } from '../../db/schema/pets';
import { weightEntries } from '../../db/schema/weights';
import type { PetHealthExportRepositoryPort } from './pet-health-export.repository.port';

@Injectable()
export class PetHealthExportRepository implements PetHealthExportRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async createLink(input: { id: string; petId: string; tokenHash: string; expiresAt: Date }) {
    await this.db.insert(petShareLinks).values(input);
  }

  async revokeLink(id: string, petId: string, now: Date): Promise<boolean> {
    const [revoked] = await this.db
      .update(petShareLinks)
      .set({ revokedAt: now })
      .where(
        and(
          eq(petShareLinks.id, id),
          eq(petShareLinks.petId, petId),
          isNull(petShareLinks.revokedAt)
        )
      )
      .returning({ id: petShareLinks.id });
    return Boolean(revoked);
  }

  async findSummary(tokenHash: string, now: Date): Promise<PublicPetHealthSummary | null> {
    const [link] = await this.db
      .select()
      .from(petShareLinks)
      .where(
        and(
          eq(petShareLinks.tokenHash, tokenHash),
          gt(petShareLinks.expiresAt, now),
          isNull(petShareLinks.revokedAt)
        )
      )
      .limit(1);
    if (!link) return null;

    const [[pet], vaccineRows, medicationRows, weightRows, dietRows] = await Promise.all([
      this.db
        .select()
        .from(pets)
        .where(and(eq(pets.id, link.petId), isNull(pets.deletedAt)))
        .limit(1),
      this.db
        .select()
        .from(immunizations)
        .where(and(eq(immunizations.petId, link.petId), isNull(immunizations.deletedAt)))
        .orderBy(desc(immunizations.administeredAt)),
      this.db
        .select()
        .from(medications)
        .where(
          and(
            eq(medications.petId, link.petId),
            isNull(medications.deletedAt),
            eq(medications.active, true)
          )
        )
        .orderBy(desc(medications.createdAt)),
      this.db
        .select()
        .from(weightEntries)
        .where(and(eq(weightEntries.petId, link.petId), isNull(weightEntries.deletedAt)))
        .orderBy(desc(weightEntries.measuredAt))
        .limit(12),
      this.db
        .select()
        .from(dietPlans)
        .where(
          and(
            eq(dietPlans.petId, link.petId),
            isNull(dietPlans.deletedAt),
            eq(dietPlans.active, true)
          )
        )
        .orderBy(desc(dietPlans.createdAt)),
    ]);
    if (!pet) return null;

    return {
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        sizeCategory: pet.sizeCategory,
        breed: pet.breed,
        baseColor: pet.baseColor,
        birthdate: pet.birthdate,
        birthdateIsEstimated: pet.birthdateIsEstimated,
        sex: pet.sex,
        neutered: pet.neutered,
        photoUri: pet.photoUri,
        avatarUri: pet.avatarUri,
        createdAt: pet.createdAt.toISOString(),
        updatedAt: pet.updatedAt.toISOString(),
      },
      immunizations: vaccineRows.map((row) => ({
        id: row.id,
        petId: row.petId,
        kind: row.kind,
        coreVaccineKey: row.coreVaccineKey,
        name: row.name,
        product: row.product,
        administeredAt: row.administeredAt,
        nextDueAt: row.nextDueAt,
        reminderDaysBefore: row.reminderDaysBefore,
        notes: row.notes,
        status: immunizationStatusAt(row.nextDueAt, row.reminderDaysBefore, now),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      medications: medicationRows.map((row) => ({
        id: row.id,
        petId: row.petId,
        name: row.name,
        dosage: row.dosage,
        times: row.times,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        instructions: row.instructions,
        active: row.active,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      weights: weightRows.map((row) => ({
        id: row.id,
        petId: row.petId,
        weightKg: Number(row.weightKg),
        measuredAt: row.measuredAt,
        notes: row.notes,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      diets: dietRows.map((row) => ({
        id: row.id,
        petId: row.petId,
        foodName: row.foodName,
        portionAmount: Number(row.portionAmount),
        portionUnit: row.portionUnit,
        mealsPerDay: row.mealsPerDay,
        times: row.times,
        notes: row.notes,
        active: row.active,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      generatedAt: now.toISOString(),
    };
  }
}
