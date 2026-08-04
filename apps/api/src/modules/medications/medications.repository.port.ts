import type {
  MedicationDoseRow,
  MedicationRow,
  NewMedicationRow,
} from '../../db/schema/medications';

export const MEDICATIONS_REPOSITORY = Symbol('MEDICATIONS_REPOSITORY');
export interface MedicationsRepositoryPort {
  create(row: NewMedicationRow, userId: string): Promise<MedicationRow | null>;
  list(petId: string, userId: string): Promise<MedicationRow[] | null>;
  find(id: string, petId: string, userId: string): Promise<MedicationRow | null>;
  update(
    id: string,
    petId: string,
    userId: string,
    patch: Partial<MedicationRow>
  ): Promise<MedicationRow | null>;
  softDelete(id: string, petId: string, userId: string): Promise<MedicationRow | null>;
  doses(petId: string, userId: string, from: Date, to: Date): Promise<MedicationDoseRow[] | null>;
  confirmDose(input: {
    id: string;
    medicationId: string;
    petId: string;
    scheduledAt: Date;
    status: 'given' | 'missed';
    confirmedBy: string;
  }): Promise<MedicationDoseRow | null>;
}
