import { Inject, Injectable } from '@nestjs/common';
import {
  createMedicationSchema,
  genId,
  medicationTimesForDate,
  type ConfirmMedicationDose,
  type CreateMedication,
  type Medication,
  type MedicationCareEvent,
  type MedicationDose,
  type UpdateMedication,
} from '@nino/shared';
import type { MedicationRow } from '../../db/schema/medications';
import {
  MEDICATIONS_REPOSITORY,
  type MedicationsRepositoryPort,
} from './medications.repository.port';

@Injectable()
export class MedicationsService {
  constructor(@Inject(MEDICATIONS_REPOSITORY) private readonly repo: MedicationsRepositoryPort) {}
  private view(row: MedicationRow): Medication {
    return {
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
    };
  }
  async create(petId: string, userId: string, input: CreateMedication) {
    const row = await this.repo.create({ id: genId(), petId, createdBy: userId, ...input }, userId);
    return row ? this.view(row) : null;
  }
  async list(petId: string, userId: string) {
    const rows = await this.repo.list(petId, userId);
    return rows?.map((row) => this.view(row)) ?? null;
  }
  async get(id: string, petId: string, userId: string) {
    const row = await this.repo.find(id, petId, userId);
    return row ? this.view(row) : null;
  }
  async update(id: string, petId: string, userId: string, input: UpdateMedication) {
    const current = await this.get(id, petId, userId);
    if (!current) return null;
    createMedicationSchema.parse({
      name: input.name ?? current.name,
      dosage: input.dosage ?? current.dosage,
      times: input.times ?? current.times,
      startsAt: input.startsAt ?? current.startsAt,
      endsAt: input.endsAt === undefined ? current.endsAt : input.endsAt,
      instructions: input.instructions === undefined ? current.instructions : input.instructions,
      active: input.active ?? current.active,
    });
    const row = await this.repo.update(id, petId, userId, input);
    return row ? this.view(row) : null;
  }
  async remove(id: string, petId: string, userId: string) {
    return (await this.repo.softDelete(id, petId, userId)) != null;
  }
  async agenda(
    petId: string,
    userId: string,
    date: string,
    timezoneOffsetMinutes = 0
  ): Promise<MedicationDose[] | null> {
    const medications = await this.list(petId, userId);
    if (!medications) return null;
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    const from = new Date(Date.UTC(year, month - 1, day) + timezoneOffsetMinutes * 60_000);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + 1);
    const logs = await this.repo.doses(petId, userId, from, to);
    if (!logs) return null;
    return medications
      .flatMap((medication) =>
        medicationTimesForDate(medication, date, timezoneOffsetMinutes).map((scheduledAt) => {
          const log = logs.find(
            (dose) =>
              dose.medicationId === medication.id && dose.scheduledAt.toISOString() === scheduledAt
          );
          return {
            id: log?.id ?? null,
            medicationId: medication.id,
            petId,
            medicationName: medication.name,
            dosage: medication.dosage,
            scheduledAt,
            status: log?.status ?? 'pending',
            confirmedAt: log?.confirmedAt.toISOString() ?? null,
          } satisfies MedicationDose;
        })
      )
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }
  async confirmDose(
    petId: string,
    medicationId: string,
    userId: string,
    input: ConfirmMedicationDose
  ): Promise<{ dose: MedicationDose; careEvent: MedicationCareEvent | null } | null> {
    const medication = await this.get(medicationId, petId, userId);
    if (!medication) return null;
    if (new Date(input.scheduledAt).getTime() > Date.now() + 5 * 60_000) return null;
    const localInstant = new Date(
      new Date(input.scheduledAt).getTime() - input.timezoneOffsetMinutes * 60_000
    );
    const localDate = localInstant.toISOString().slice(0, 10);
    if (
      !medicationTimesForDate(medication, localDate, input.timezoneOffsetMinutes).includes(
        input.scheduledAt
      )
    )
      return null;
    const row = await this.repo.confirmDose({
      id: genId(),
      medicationId,
      petId,
      scheduledAt: new Date(input.scheduledAt),
      status: input.status,
      confirmedBy: userId,
    });
    if (!row) return null;
    const dose = {
      id: row.id,
      medicationId,
      petId,
      medicationName: medication.name,
      dosage: medication.dosage,
      scheduledAt: row.scheduledAt.toISOString(),
      status: row.status,
      confirmedAt: row.confirmedAt.toISOString(),
    } satisfies MedicationDose;
    return {
      dose,
      careEvent:
        row.status === 'given'
          ? {
              type: 'medication_dose_given',
              petId,
              doseId: row.id,
              occurredAt: row.confirmedAt.toISOString(),
            }
          : null,
    };
  }
}
