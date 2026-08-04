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
        // O lock no pet também bloqueia o KEY SHARE usado pela FK de uma nova membership.
        // Assim nenhum co-tutor pode aparecer entre o plano e o delete irreversível no bucket.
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

      // Admissão e finalização de gerações usam a mesma trava. Ela vem depois dos locks de
      // ownership para manter uma ordem única e evitar deadlock com workers já em processamento.
      // Mantê-la até o commit impede novos jobs/objetos depois que o plano for materializado.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);

      // Sequencial, não `Promise.all` (#507): a transação usa um client `pg` só, e disparar as duas
      // queries "em paralelo" nele nunca ganhou latência — o driver já serializava por trás, e
      // agora avisa que vai deixar de aceitar o padrão em pg@9.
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

      // O bucket não tem rollback. Aqui grava-se só a INTENÇÃO de apagar, na mesma transação das
      // linhas; o objeto morre depois do commit. Se o processo cair no meio, a varredura termina.
      // Ver o comentário do schema `storage_deletions` para o porquê desta ordem.
      if (storageRefs.length) {
        await tx.insert(storageDeletions).values(
          storageRefs.map((ref) => ({ id: genId(), ref, reason: 'account_deleted' as const })),
        );
      }

      // Decisão do Maestro (2026-07-25): dado pessoal e de saúde são ELIMINADOS, não viram
      // trilha. Por isso DELETE de verdade, e não `deletedAt` — soft delete retém exatamente o
      // que o direito de eliminação manda remover.
      const jobIds = jobs
        .filter((job) => job.requestedBy === userId || (job.petId != null && exclusivePetIds.includes(job.petId)))
        .map((job) => job.id);
      if (jobIds.length) {
        await tx.delete(generationJobs).where(inArray(generationJobs.id, jobIds));
      }
      // O pet exclusivo leva junto, por cascade, todo o histórico de saúde dele — inclusive os
      // medical_records já contabilizados acima.
      if (exclusivePetIds.length) {
        await tx.delete(pets).where(inArray(pets.id, exclusivePetIds));
      }
      // Sobram as memberships de pet COMPARTILHADO: o pet fica (é do co-tutor), o vínculo sai.
      await tx.delete(petMembers).where(eq(petMembers.userId, userId));
      const deleted = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      if (deleted.length !== 1) return null;

      // Prova anônima de que o pedido foi atendido. Nenhuma coluna identifica pessoa ou pet.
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
    // `inputPhotoRef` vem do corpo do enqueue: o cliente escolhe a string, e o único portão do
    // enqueue é `storage.owns()`, que aceita QUALQUER chave do bucket. Sem esta cerca, alguém
    // poderia enfileirar um job apontando para o anexo médico de outra pessoa e apagá-lo ao
    // excluir a própria conta. Só apagamos o input que o SERVIDOR criou para ESTE job.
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
