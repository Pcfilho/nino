import { Inject, Injectable } from '@nestjs/common';
import { genId } from '@nino/shared';
import { and, desc, eq, exists, isNull } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import {
  medicalRecords,
  type MedicalRecordRow,
  type NewMedicalRecordRow,
} from '../../db/schema/medical-records';
import { petMembers, pets } from '../../db/schema/pets';
import { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import type {
  MedicalRecordPatch,
  MedicalRecordsRepositoryPort,
} from './medical-records.repository.port';

@Injectable()
export class MedicalRecordsRepository implements MedicalRecordsRepositoryPort {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly storageDeletions: StorageDeletionRepository
  ) {}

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

  async canAccess(petId: string, userId: string): Promise<boolean> {
    const [member] = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    return member != null;
  }

  async create(row: NewMedicalRecordRow, userId: string): Promise<MedicalRecordRow | null> {
    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .select({ petId: petMembers.petId })
        .from(petMembers)
        .where(this.membership(row.petId, userId))
        .limit(1);
      if (!member) return null;

      const [created] = await tx.insert(medicalRecords).values(row).returning();
      if (created) {
        await tx.insert(careEvents).values({
          id: genId(),
          petId: created.petId,
          type: 'medical_record_saved',
          sourceId: created.id,
          occurredAt: created.createdAt,
        });
      }
      return created ?? null;
    });
  }

  async list(petId: string, userId: string): Promise<MedicalRecordRow[] | null> {
    const [member] = await this.db
      .select({ petId: petMembers.petId })
      .from(petMembers)
      .where(this.membership(petId, userId))
      .limit(1);
    if (!member) return null;

    return this.db
      .select()
      .from(medicalRecords)
      .where(and(eq(medicalRecords.petId, petId), isNull(medicalRecords.deletedAt)))
      .orderBy(desc(medicalRecords.occurredAt), desc(medicalRecords.createdAt));
  }

  async find(id: string, petId: string, userId: string): Promise<MedicalRecordRow | null> {
    const [row] = await this.db
      .select({ record: medicalRecords })
      .from(medicalRecords)
      .innerJoin(
        petMembers,
        and(eq(petMembers.petId, medicalRecords.petId), eq(petMembers.userId, userId))
      )
      .innerJoin(pets, and(eq(pets.id, medicalRecords.petId), isNull(pets.deletedAt)))
      .where(
        and(
          eq(medicalRecords.id, id),
          eq(medicalRecords.petId, petId),
          isNull(medicalRecords.deletedAt)
        )
      )
      .limit(1);
    return row?.record ?? null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    patch: MedicalRecordPatch,
    replacedAttachmentUrls: readonly string[] = []
  ): Promise<MedicalRecordRow | null> {
    // O agendamento da exclusão dos anexos substituídos precisa commitar junto com a troca da
    // linha: se o UPDATE ficasse fora desta transação, uma falha no outbox depois dele deixaria
    // o anexo antigo órfão no bucket sem nenhuma linha em storage_deletions pedindo sua exclusão
    // (ver o comentário do schema `storage_deletions`).
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const [updated] = await tx
        .update(medicalRecords)
        .set({ ...patch, updatedAt: new Date() })
        .where(
          and(
            eq(medicalRecords.id, id),
            eq(medicalRecords.petId, petId),
            isNull(medicalRecords.deletedAt),
            exists(
              tx
                .select({ petId: petMembers.petId })
                .from(petMembers)
                .where(and(eq(petMembers.petId, petId), eq(petMembers.userId, userId)))
            ),
            exists(
              tx
                .select({ id: pets.id })
                .from(pets)
                .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
            )
          )
        )
        .returning();
      // Sem UPDATE não há anexo órfão de fato (a linha não mudou) — agendar aqui apagaria um
      // anexo ainda em uso caso a corrida tenha invalidado a condição do WHERE.
      if (updated && replacedAttachmentUrls.length) {
        await this.storageDeletions.schedule(
          replacedAttachmentUrls,
          'medical_record_deleted',
          tx
        );
      }
      return updated ?? null;
    });
  }

  async softDelete(id: string, petId: string, userId: string): Promise<MedicalRecordRow | null> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const [deleted] = await tx
        .update(medicalRecords)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(medicalRecords.id, id),
            eq(medicalRecords.petId, petId),
            isNull(medicalRecords.deletedAt),
            exists(
              tx
                .select({ petId: petMembers.petId })
                .from(petMembers)
                .where(and(eq(petMembers.petId, petId), eq(petMembers.userId, userId)))
            ),
            exists(
              tx
                .select({ id: pets.id })
                .from(pets)
                .where(and(eq(pets.id, petId), isNull(pets.deletedAt)))
            )
          )
        )
        .returning();
      if (deleted) {
        await tx
          .delete(careEvents)
          .where(
            and(
              eq(careEvents.type, 'medical_record_saved'),
              eq(careEvents.sourceId, deleted.id)
            )
          );
        // Mesma transação do soft delete (#392): se o agendamento falhar, o rollback desfaz o
        // `deletedAt` também. Sem isso, um retry do DELETE encontraria a linha já marcada como
        // apagada (softDelete filtra isNull(deletedAt)) e devolveria null sem NUNCA agendar —
        // exatamente o vazamento que esta issue existe para fechar.
        await this.storageDeletions.schedule(
          deleted.attachments.map((attachment) => attachment.url),
          'medical_record_deleted',
          tx
        );
      }
      return deleted ?? null;
    });
  }
}
