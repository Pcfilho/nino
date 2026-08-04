import type {
  MedicationRow,
  MedicationDoseRow,
  NewMedicationRow,
} from '../../db/schema/medications';
import { MedicationsService } from './medications.service';
import type { MedicationsRepositoryPort } from './medications.repository.port';

class FakeRepo implements MedicationsRepositoryPort {
  medication: MedicationRow | null = null;
  dose: MedicationDoseRow | null = null;
  careEvents = 0;
  async create(row: NewMedicationRow) {
    this.medication = {
      ...row,
      endsAt: row.endsAt ?? null,
      instructions: row.instructions ?? null,
      active: row.active ?? true,
      createdBy: row.createdBy ?? null,
      createdAt: new Date('2026-07-19T12:00:00Z'),
      updatedAt: new Date('2026-07-19T12:00:00Z'),
      deletedAt: null,
    };
    return this.medication;
  }
  async list() {
    return this.medication ? [this.medication] : [];
  }
  async find() {
    return this.medication;
  }
  async update() {
    return this.medication;
  }
  async softDelete() {
    return this.medication;
  }
  async doses() {
    return this.dose ? [this.dose] : [];
  }
  async confirmDose(input: {
    id: string;
    medicationId: string;
    petId: string;
    scheduledAt: Date;
    status: 'given' | 'missed';
    confirmedBy: string;
  }) {
    this.dose = {
      ...input,
      confirmedAt: new Date('2026-07-19T12:01:00Z'),
      createdAt: new Date('2026-07-19T12:01:00Z'),
    };
    if (input.status === 'given') this.careEvents += 1;
    return this.dose;
  }
}

describe('MedicationsService', () => {
  const petId = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
  const userId = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
  it('derives the daily agenda from medication times', async () => {
    const repo = new FakeRepo();
    const service = new MedicationsService(repo);
    await service.create(petId, userId, {
      name: 'Antibiótico',
      dosage: '1 comprimido',
      times: ['20:00', '08:00'],
      startsAt: '2026-07-19',
      endsAt: '2026-07-25',
      instructions: null,
      active: true,
    });
    await expect(service.agenda(petId, userId, '2026-07-19')).resolves.toMatchObject([
      { medicationName: 'Antibiótico', scheduledAt: '2026-07-19T08:00:00.000Z', status: 'pending' },
      { medicationName: 'Antibiótico', scheduledAt: '2026-07-19T20:00:00.000Z', status: 'pending' },
    ]);
  });
  it('persists given and missed, emitting care only for given', async () => {
    const repo = new FakeRepo();
    const service = new MedicationsService(repo);
    const medication = await service.create(petId, userId, {
      name: 'Remédio',
      dosage: '5 ml',
      times: ['08:00'],
      startsAt: '2026-07-19',
      endsAt: null,
      instructions: null,
      active: true,
    });
    await expect(
      service.confirmDose(petId, medication!.id, userId, {
        scheduledAt: '2026-07-19T08:00:00.000Z',
        status: 'missed',
        timezoneOffsetMinutes: 0,
      })
    ).resolves.toMatchObject({ dose: { status: 'missed' }, careEvent: null });
    await expect(
      service.confirmDose(petId, medication!.id, userId, {
        scheduledAt: '2026-07-19T08:00:00.000Z',
        status: 'given',
        timezoneOffsetMinutes: 0,
      })
    ).resolves.toMatchObject({
      dose: { status: 'given' },
      careEvent: { type: 'medication_dose_given' },
    });
    expect(repo.careEvents).toBe(1);
  });

  it('rejects confirmation outside the prescribed schedule', async () => {
    const repo = new FakeRepo();
    const service = new MedicationsService(repo);
    const medication = await service.create(petId, userId, {
      name: 'Remédio',
      dosage: '5 ml',
      times: ['08:00'],
      startsAt: '2026-07-19',
      endsAt: null,
      instructions: null,
      active: true,
    });
    await expect(
      service.confirmDose(petId, medication!.id, userId, {
        scheduledAt: '2026-07-19T09:00:00.000Z',
        status: 'given',
        timezoneOffsetMinutes: 0,
      })
    ).resolves.toBeNull();
    expect(repo.careEvents).toBe(0);
  });
});
