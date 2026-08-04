import { Inject, Injectable } from '@nestjs/common';
import {
  genId,
  type CreateMedicalRecord,
  type MedicalAttachmentInput,
  type MedicalRecord,
  type UpdateMedicalRecord,
} from '@nino/shared';

import type {
  MedicalRecordAttachmentRow,
  MedicalRecordRow,
} from '../../db/schema/medical-records';
import {
  dataUrlToBytes,
  resolveDeliveryUrl,
  STORAGE,
  type StoragePort,
} from '../generation/storage.port';
import {
  MEDICAL_RECORDS_REPOSITORY,
  type MedicalRecordPatch,
  type MedicalRecordsRepositoryPort,
} from './medical-records.repository.port';

@Injectable()
export class MedicalRecordsService {
  constructor(
    @Inject(MEDICAL_RECORDS_REPOSITORY)
    private readonly repo: MedicalRecordsRepositoryPort,
    @Inject(STORAGE) private readonly storage: StoragePort
  ) {}

  private async view(row: MedicalRecordRow): Promise<MedicalRecord> {
    return {
      id: row.id,
      petId: row.petId,
      type: row.type as MedicalRecord['type'],
      title: row.title,
      occurredAt: row.occurredAt,
      notes: row.notes,
      attachments: await Promise.all((row.attachments ?? []).map(async (attachment) => ({
        ...attachment,
        url: await resolveDeliveryUrl(this.storage, attachment.url),
      }))) as MedicalRecord['attachments'],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async uploadAttachments(
    petId: string,
    recordId: string,
    attachments: MedicalAttachmentInput[]
  ): Promise<MedicalRecordAttachmentRow[]> {
    return Promise.all(
      attachments.map(async (attachment) => {
        const id = genId();
        const { bytes, contentType } = dataUrlToBytes(attachment.dataUrl);
        const url = await this.storage.put(
          `medical-records/${petId}/${recordId}/${id}`,
          bytes,
          contentType
        );
        return { id, name: attachment.name, mimeType: attachment.mimeType, url };
      })
    );
  }

  async create(petId: string, userId: string, input: CreateMedicalRecord) {
    // Authorize before upload so a non-member cannot create storage objects.
    if (!(await this.repo.canAccess(petId, userId))) return null;
    const id = genId();
    const attachments = await this.uploadAttachments(petId, id, input.attachments);
    const row = await this.repo.create(
      { ...input, id, petId, createdBy: userId, attachments },
      userId
    );
    return row ? this.view(row) : null;
  }

  async list(petId: string, userId: string) {
    const rows = await this.repo.list(petId, userId);
    return rows ? Promise.all(rows.map((row) => this.view(row))) : null;
  }

  async get(id: string, petId: string, userId: string) {
    const row = await this.repo.find(id, petId, userId);
    return row ? this.view(row) : null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    input: UpdateMedicalRecord
  ) {
    // The membership-scoped read also prevents unauthorized uploads, and doubles as the
    // "before" snapshot we need to know which attachments a replace leaves behind.
    const existing = await this.repo.find(id, petId, userId);
    if (!existing) return null;
    const patch: MedicalRecordPatch = { ...input, attachments: undefined };
    // O contrato de PATCH não referencia anexo existente por id — só aceita bytes (`dataUrl`) —
    // e `uploadAttachments` gera uma chave nova por item (genId()) mesmo quando o cliente reenvia
    // o mesmo arquivo. Então não existe forma de o cliente dizer "mantém este": um PATCH com
    // `attachments` é sempre a troca do conjunto inteiro, e TODOS os anexos anteriores viram
    // órfãos, não só os que sumiram da lista nova.
    const replacedAttachmentUrls = input.attachments
      ? existing.attachments.map((attachment) => attachment.url)
      : [];
    if (input.attachments) {
      patch.attachments = await this.uploadAttachments(petId, id, input.attachments);
    }
    // O repositório agenda a exclusão destes anexos NA MESMA transação do UPDATE (#392) — ver
    // MedicalRecordsRepository.update.
    const row = await this.repo.update(id, petId, userId, patch, replacedAttachmentUrls);
    if (!row) return null;
    return this.view(row);
  }

  async remove(id: string, petId: string, userId: string) {
    // O repositório agenda a exclusão dos anexos NA MESMA transação do soft delete (#392) — ver
    // MedicalRecordsRepository.softDelete.
    const deleted = await this.repo.softDelete(id, petId, userId);
    return deleted != null;
  }
}
