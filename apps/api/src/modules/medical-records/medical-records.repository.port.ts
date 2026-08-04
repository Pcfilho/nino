import type { UpdateMedicalRecord } from '@nino/shared';

import type {
  MedicalRecordAttachmentRow,
  MedicalRecordRow,
  NewMedicalRecordRow,
} from '../../db/schema/medical-records';

export const MEDICAL_RECORDS_REPOSITORY = Symbol('MEDICAL_RECORDS_REPOSITORY');

export type MedicalRecordPatch = Omit<UpdateMedicalRecord, 'attachments'> & {
  attachments?: MedicalRecordAttachmentRow[];
};

export interface MedicalRecordsRepositoryPort {
  canAccess(petId: string, userId: string): Promise<boolean>;
  create(row: NewMedicalRecordRow, userId: string): Promise<MedicalRecordRow | null>;
  list(petId: string, userId: string): Promise<MedicalRecordRow[] | null>;
  find(id: string, petId: string, userId: string): Promise<MedicalRecordRow | null>;
  update(
    id: string,
    petId: string,
    userId: string,
    patch: MedicalRecordPatch,
    // URLs de anexos anteriores que a troca desta linha torna órfãos. Precisa chegar até aqui
    // porque o agendamento da exclusão (#392) tem que viver na MESMA transação do UPDATE — só o
    // repositório abre essa transação.
    replacedAttachmentUrls?: readonly string[]
  ): Promise<MedicalRecordRow | null>;
  softDelete(id: string, petId: string, userId: string): Promise<MedicalRecordRow | null>;
}
