import { Inject, Injectable } from '@nestjs/common';
import { and, eq, exists, inArray, isNull, sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { generationJobs, type GenerationJobRow } from '../../db/schema/generation-jobs';
import { medicalRecords, type MedicalRecordAttachmentRow } from '../../db/schema/medical-records';
import { petMembers, pets, type NewPetRow, type PetRow } from '../../db/schema/pets';
import { isJobInputStorageRef, STORAGE, type StoragePort } from '../generation/storage.port';
import { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import type { PetDeletionOutcome, PetsRepositoryPort } from './pets.repository.port';

@Injectable()
export class PetsRepository implements PetsRepositoryPort {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: StoragePort,
    private readonly storageDeletions: StorageDeletionRepository
  ) {}

  async create(row: NewPetRow, userId: string): Promise<PetRow> {
    return this.db.transaction(async (tx) => {
      const [pet] = await tx.insert(pets).values(row).returning();
      await tx.insert(petMembers).values({ petId: pet.id, userId, role: 'owner' });
      return pet;
    });
  }

  async listForUser(userId: string): Promise<PetRow[]> {
    const memberships = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(eq(petMembers.userId, userId));
    if (memberships.length === 0) return [];
    return this.db
      .select()
      .from(pets)
      .where(
        and(
          inArray(
            pets.id,
            memberships.map(({ petId }) => petId)
          ),
          isNull(pets.deletedAt)
        )
      );
  }

  async findForUser(id: string, userId: string): Promise<PetRow | null> {
    const [pet] = await this.db
      .select({ pet: pets })
      .from(pets)
      .innerJoin(petMembers, and(eq(petMembers.petId, pets.id), eq(petMembers.userId, userId)))
      .where(and(eq(pets.id, id), isNull(pets.deletedAt)))
      .limit(1);
    return pet?.pet ?? null;
  }

  async update(id: string, userId: string, patch: Partial<PetRow>): Promise<PetRow | null> {
    const [updated] = await this.db
      .update(pets)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(pets.id, id),
          isNull(pets.deletedAt),
          exists(
            this.db
              .select({ petId: petMembers.petId })
              .from(petMembers)
              .where(and(eq(petMembers.petId, pets.id), eq(petMembers.userId, userId)))
          )
        )
      )
      .returning();
    return updated ?? null;
  }

  async deletePet(id: string, userId: string): Promise<PetDeletionOutcome | null> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;

      const [pet] = await tx
        .select()
        .from(pets)
        .where(and(eq(pets.id, id), isNull(pets.deletedAt)))
        .for('update')
        .limit(1);
      if (!pet) return null;

      const members = await tx
        .select({ userId: petMembers.userId })
        .from(petMembers)
        .where(eq(petMembers.petId, id))
        .for('update');
      if (!members.some((member) => member.userId === userId)) return null;
      const shared = members.some((member) => member.userId !== userId);

      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);

      if (shared) {
        await tx
          .delete(petMembers)
          .where(and(eq(petMembers.petId, id), eq(petMembers.userId, userId)));
        return { storageRefs: [], shared: true };
      }

      const recordRows = await tx
        .select({ attachments: medicalRecords.attachments })
        .from(medicalRecords)
        .where(and(eq(medicalRecords.petId, id), isNull(medicalRecords.deletedAt)));
      const jobs = await tx
        .select({
          id: generationJobs.id,
          inputPhotoRef: generationJobs.inputPhotoRef,
          result: generationJobs.result,
        })
        .from(generationJobs)
        .where(eq(generationJobs.petId, id));
      const storageRefs = collectPetStorageRefs(this.storage, pet, recordRows, jobs);
      if (storageRefs.length) {
        await this.storageDeletions.schedule(storageRefs, 'pet_deleted', tx);
      }

      const jobIds = jobs.map((job) => job.id);
      if (jobIds.length) {
        await tx.delete(generationJobs).where(inArray(generationJobs.id, jobIds));
      }
      await tx.delete(pets).where(eq(pets.id, id));

      return { storageRefs, shared: false };
    });
  }
}

type PetRecordRow = { attachments: MedicalRecordAttachmentRow[] };
type PetJobRow = Pick<GenerationJobRow, 'id' | 'inputPhotoRef' | 'result'>;

export function collectPetStorageRefs(
  storage: StoragePort,
  pet: Pick<PetRow, 'photoUri' | 'avatarUri'>,
  records: readonly PetRecordRow[],
  jobs: readonly PetJobRow[]
): string[] {
  const refs = new Set<string>();
  const add = (ref: string | null | undefined) => {
    if (ref) refs.add(ref);
  };
  if (pet.photoUri) add(storage.canonicalRef(pet.photoUri));
  if (pet.avatarUri) add(storage.canonicalRef(pet.avatarUri));
  for (const record of records) {
    for (const attachment of record.attachments) add(attachment.url);
  }
  for (const job of jobs) {
    if (isJobInputStorageRef(job.inputPhotoRef, job.id)) add(job.inputPhotoRef);
    add(job.result?.portraitUrl);
    add(job.result?.bustUrl);
    for (const portrait of job.result?.portraits ?? []) add(portrait.url);
  }
  return [...refs];
}
