import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { genId } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { accountDeletionEvents } from '../../db/schema/account-deletion-events';
import { generationJobs, type GenerationJobRow } from '../../db/schema/generation-jobs';
import { medicalRecords } from '../../db/schema/medical-records';
import { petMembers, pets } from '../../db/schema/pets';
import { storageDeletions } from '../../db/schema/storage-deletions';
import { users } from '../../db/schema/users';
import { isJobInputStorageRef } from '../generation/storage.port';
import type {
  AccountDeletionResult,
  AccountDeletionRepositoryPort,
} from './account-deletion.repository.port';

@Injectable()
export class AccountDeletionRepository implements AccountDeletionRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async clearStorageDeletions(refs: readonly string[]): Promise<void> {
    if (!refs.length) return;
    await this.db.delete(storageDeletions).where(inArray(storageDeletions.ref, [...refs]));
  }

  async recordStorageDeletionFailure(ref: string, error: string): Promise<void> {
    await this.db
      .update(storageDeletions)
      .set({
        attempts: sql`${storageDeletions.attempts} + 1`,
        lastError: error.slice(0, 500),
        lastAttemptAt: new Date(),
      })
      .where(eq(storageDeletions.ref, ref));
  }

  async deleteAccount(userId: string): Promise<AccountDeletionResult | null> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .for('update')
        .limit(1);
      if (!user) return null;

      const memberships = await tx
        .select({ petId: petMembers.petId })
        .from(petMembers)
        .where(eq(petMembers.userId, userId))
        .for('update');
      const petIds = memberships.map(({ petId }) => petId);
      if (petIds.length) {
        await tx.select({ id: pets.id }).from(pets).where(inArray(pets.id, petIds)).for('update');
      }
      const allMembers = petIds.length
        ? await tx
            .select({ petId: petMembers.petId, userId: petMembers.userId })
            .from(petMembers)
            .where(inArray(petMembers.petId, petIds))
            .for('update')
        : [];
      const sharedPetIds = new Set(
        allMembers.filter((member) => member.userId !== userId).map((member) => member.petId),
      );
      const exclusivePetIds = petIds.filter((petId) => !sharedPetIds.has(petId));

      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);

      const recordRows = exclusivePetIds.length
        ? await tx
            .select({ attachments: medicalRecords.attachments })
            .from(medicalRecords)
            .where(inArray(medicalRecords.petId, exclusivePetIds))
        : [];
      const jobs = await tx
        .select({
          id: generationJobs.id,
          petId: generationJobs.petId,
          requestedBy: generationJobs.requestedBy,
          inputPhotoRef: generationJobs.inputPhotoRef,
          result: generationJobs.result,
        })
        .from(generationJobs)
        .where(
          exclusivePetIds.length
            ? or(
                eq(generationJobs.requestedBy, userId),
                inArray(generationJobs.petId, exclusivePetIds),
              )
            : eq(generationJobs.requestedBy, userId),
        );
      const storageRefs = collectAccountStorageRefs(
        userId,
        new Set(exclusivePetIds),
        recordRows,
        jobs,
      );

      if (storageRefs.length) {
        await tx.insert(storageDeletions).values(
          storageRefs.map((ref) => ({ id: genId(), ref, reason: 'account_deleted' as const })),
        );
      }

      const jobIds = jobs
        .filter((job) => job.requestedBy === userId || (job.petId != null && exclusivePetIds.includes(job.petId)))
        .map((job) => job.id);
      if (jobIds.length) {
        await tx.delete(generationJobs).where(inArray(generationJobs.id, jobIds));
      }
      if (exclusivePetIds.length) {
        await tx.delete(pets).where(inArray(pets.id, exclusivePetIds));
      }
      await tx.delete(petMembers).where(eq(petMembers.userId, userId));
      const deleted = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      if (deleted.length !== 1) return null;

      await tx.insert(accountDeletionEvents).values({
        id: genId(),
        petsDeleted: exclusivePetIds.length,
        medicalRecordsDeleted: recordRows.length,
        generationJobsDeleted: jobIds.length,
        storageObjectsScheduled: storageRefs.length,
      });

      return {
        storageRefs,
        petsDeleted: exclusivePetIds.length,
        medicalRecordsDeleted: recordRows.length,
        generationJobsDeleted: jobIds.length,
      };
    });
  }
}

type MedicalStorageRow = { attachments: Array<{ url: string }> };
type GenerationStorageRow = Pick<
  GenerationJobRow,
  'id' | 'petId' | 'requestedBy' | 'inputPhotoRef' | 'result'
>;

export function collectAccountStorageRefs(
  userId: string,
  exclusivePetIds: ReadonlySet<string>,
  recordsForDeletion: readonly MedicalStorageRow[],
  jobs: readonly GenerationStorageRow[],
): string[] {
  const refs = new Set<string>();
  const add = (ref: string | null | undefined) => {
    if (ref) refs.add(ref);
  };

  for (const record of recordsForDeletion) {
    for (const attachment of record.attachments) add(attachment.url);
  }
  for (const job of jobs) {
    const deletesPet = job.petId != null && exclusivePetIds.has(job.petId);
    const detachedOwnJob = job.requestedBy === userId && job.petId == null;
    const ownInput = isJobInputStorageRef(job.inputPhotoRef, job.id);
    if (ownInput && (deletesPet || detachedOwnJob || job.requestedBy === userId)) {
      add(job.inputPhotoRef);
    }
    if (deletesPet || detachedOwnJob) {
      add(job.result?.portraitUrl);
      add(job.result?.bustUrl);
      for (const portrait of job.result?.portraits ?? []) add(portrait.url);
    }
  }
  return [...refs];
}
