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

  /**
   * #423 — decide o que "apagar pet" significa e materializa a decisão.
   *
   * A trava é a mesma ordem de `AccountDeletionRepository.deleteAccount`: lock do pet, lock de
   * TODOS os membros, e só depois o advisory lock global (117) que a admissão/finalização de
   * geração também usa — sem ele, um job poderia ser admitido para este pet entre o plano e o
   * commit, e o retrato dele escaparia da lista de refs agendada aqui.
   */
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
        // Pergunta 2 da #423: o pet também é do co-tutor — não é dado que um tutor sozinho possa
        // eliminar. Só o vínculo de quem pediu sai; pet, saúde e storage ficam intactos para quem
        // fica. Mesma regra que `AccountDeletionRepository` já usa para pet compartilhado.
        await tx
          .delete(petMembers)
          .where(and(eq(petMembers.petId, id), eq(petMembers.userId, userId)));
        return { storageRefs: [], shared: true };
      }

      // Exclusivo (só o titular é membro): os anexos médicos ATIVOS e os jobs de geração deste
      // pet são o universo de objetos que só existem por causa dele — coletados ANTES de apagar
      // as linhas, na mesma transação, para que a intenção de apagar sobreviva mesmo se o processo
      // cair logo depois do commit (ver o comentário do schema `storage_deletions`).
      //
      // `isNull(deletedAt)` continua aqui mesmo com o DELETE cascateando sobre registro médico já
      // soft-deletado: `MedicalRecordsRepository.softDelete` JÁ agendou os anexos dele no outbox na
      // transação do próprio soft delete. Recolher aqui não fecharia vazamento nenhum — só
      // reagendaria ref cuja intenção já está gravada (ou cujo objeto já saiu do bucket).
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

      // Decisão do Paulo (2026-07-26, #423): dado pessoal e de saúde são ELIMINADOS, não viram
      // trilha — a MESMA frase que `AccountDeletionRepository.deleteAccount` já cumpria desde
      // 25/07, agora produzindo o mesmo resultado nos dois caminhos. Não há janela de
      // arrependimento (pergunta 1 da #423), e o "desfazer" que o soft delete parecia preservar já
      // era ficção: o storage é apagado logo após este commit, então as linhas de `medical_records`
      // que sobreviviam guardavam `attachments` apontando para refs inexistentes.
      //
      // `generation_jobs` PRECISA de DELETE explícito: `generationJobs.petId` é uuid solto, sem FK
      // para `pets` (ver `db/schema/generation-jobs.ts`), então o cascade do pet não o alcança.
      // Apagar por `id` do conjunto já lido — e não por `petId` — mantém "o que foi agendado para
      // o bucket" e "o que saiu do banco" exatamente o mesmo conjunto.
      const jobIds = jobs.map((job) => job.id);
      if (jobIds.length) {
        await tx.delete(generationJobs).where(inArray(generationJobs.id, jobIds));
      }
      // O pet leva junto, por cascade, todo o histórico de saúde dele — `medical_records`,
      // `medications`, `weights`, `immunizations`, `diets`, `chat`, `care_events`,
      // `nino_bond_events`, `pet_share_links` e a própria membership.
      await tx.delete(pets).where(eq(pets.id, id));

      return { storageRefs, shared: false };
    });
  }
}

type PetRecordRow = { attachments: MedicalRecordAttachmentRow[] };
type PetJobRow = Pick<GenerationJobRow, 'id' | 'inputPhotoRef' | 'result'>;

/**
 * Refs de storage de um pet EXCLUSIVO prestes a ser eliminado.
 *
 * ARMADILHA MEDIDA (#423): `pet.avatarUri` costuma ser o MESMO objeto que
 * `job.result.portraitUrl` do job que o gerou — a adoção do retrato grava a referência durável
 * nos dois lugares (`PetsService.toProfile`/`create`). Por isso a coleta usa `Set`: contar o
 * mesmo objeto duas vezes não muda o que sai do bucket, mas com array duplicaria a tentativa de
 * exclusão (e, com `StorageDeletionRepository.schedule`, seria só trabalho redundante — mas
 * plantar a suposição de "1 ref = 1 objeto" em outro lugar que não deduplique já foi o motivo da
 * armadilha aparecer).
 */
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
    // Mesma cerca de `collectAccountStorageRefs` (`account-deletion.repository.ts`): só apaga o
    // input que o SERVIDOR gravou sob a chave deste job — `inputPhotoRef` vem do corpo do enqueue
    // e o portão do enqueue (`storage.owns`) aceita qualquer chave do bucket.
    if (isJobInputStorageRef(job.inputPhotoRef, job.id)) add(job.inputPhotoRef);
    add(job.result?.portraitUrl);
    add(job.result?.bustUrl);
    for (const portrait of job.result?.portraits ?? []) add(portrait.url);
  }
  return [...refs];
}
