import type { Immunization, MedicationDose, WeightEntry } from '@nino/shared';

import type { ImmunizationsService } from '../immunizations/immunizations.service';
import type { MedicationsService } from '../medications/medications.service';
import type { WeightsService } from '../weights/weights.service';
import { DailyDigestService } from './daily-digest.service';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';

function service(input: {
  doses?: MedicationDose[] | null;
  medications?: unknown[] | null;
  immunizations?: Immunization[] | null;
  weights?: WeightEntry[] | null;
}) {
  const medications = {
    agenda: jest.fn().mockResolvedValue(input.doses === undefined ? [] : input.doses),
    list: jest.fn().mockResolvedValue(input.medications === undefined ? [] : input.medications),
  };
  const immunizations = {
    list: jest.fn().mockResolvedValue(
      input.immunizations === undefined ? [] : input.immunizations
    ),
  };
  const weights = {
    list: jest.fn().mockResolvedValue(input.weights === undefined ? [] : input.weights),
  };
  return new DailyDigestService(
    medications as unknown as MedicationsService,
    immunizations as unknown as ImmunizationsService,
    weights as unknown as WeightsService
  );
}

describe('DailyDigestService', () => {
  it('agrega doses pendentes, vacina vencendo e pesagem semanal', async () => {
    const digest = await service({
      doses: [
        {
          id: null,
          medicationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ab1',
          petId: PET_ID,
          medicationName: 'Antibiótico',
          dosage: '1 comprimido',
          scheduledAt: '2026-07-20T08:00:00.000Z',
          status: 'pending',
          confirmedAt: null,
        },
      ],
      medications: [{}],
      immunizations: [
        {
          id: '018f47e2-7d9a-7f21-a506-4b6be6f27ab2',
          petId: PET_ID,
          kind: 'vaccine',
          coreVaccineKey: null,
          name: 'V10',
          product: null,
          administeredAt: '2025-07-25',
          nextDueAt: '2026-07-25',
          reminderDaysBefore: 7,
          notes: null,
          status: 'due_soon',
          createdAt: '2025-07-25T12:00:00.000Z',
          updatedAt: '2025-07-25T12:00:00.000Z',
        },
      ],
      weights: [],
    }).get(PET_ID, USER_ID, '2026-07-20', 0);

    expect(digest).toMatchObject({ state: 'pending' });
    expect(digest?.items.map((item) => item.kind)).toEqual([
      'medication',
      'immunization',
      'weight',
    ]);
  });

  it('retorna reforço positivo quando há dados e nada pendente', async () => {
    const digest = await service({
      weights: [
        {
          id: '018f47e2-7d9a-7f21-a506-4b6be6f27ab3',
          petId: PET_ID,
          weightKg: 8.2,
          measuredAt: '2026-07-19',
          notes: null,
          createdAt: '2026-07-19T12:00:00.000Z',
          updatedAt: '2026-07-19T12:00:00.000Z',
        },
      ],
    }).get(PET_ID, USER_ID, '2026-07-20', 0);

    expect(digest).toMatchObject({ state: 'complete', items: [] });
  });

  it('não revela se o pet não pertence ao tutor', async () => {
    await expect(
      service({ doses: null, medications: null, immunizations: null, weights: null }).get(
        PET_ID,
        USER_ID,
        '2026-07-20',
        0
      )
    ).resolves.toBeNull();
  });
});
