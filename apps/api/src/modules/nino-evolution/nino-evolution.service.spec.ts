import type { NinoCareType } from '@nino/shared';

import { deriveNinoEvolution } from './nino-evolution.service';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const NOW = new Date('2026-07-20T12:00:00.000Z');

describe('deriveNinoEvolution', () => {
  it('acumula cuidado real com teto diário e celebra marcos', () => {
    const evolution = deriveNinoEvolution(
      PET_ID,
      ['medication_dose_given', 'immunization_logged', 'weight_logged', 'diet_plan_saved'].map(
        (type, index) => ({
          type: type as NinoCareType,
          occurredAt: new Date(NOW.getTime() - index * 1_000),
        })
      ),
      NOW
    );

    expect(evolution).toMatchObject({
      careCount: 3,
      milestone: 1,
      expression: 'happy',
      latestCareType: 'weight_logged',
    });
  });

  it('pausa sem zerar vínculo, culpa ou expressão de sofrimento', () => {
    const evolution = deriveNinoEvolution(
      PET_ID,
      [{ type: 'weight_logged', occurredAt: new Date('2026-07-01T12:00:00.000Z') }],
      NOW
    );

    expect(evolution).toMatchObject({
      careCount: 1,
      milestone: 1,
      paused: true,
      expression: 'resting',
    });
  });

  it('não tem regressão por ausência: eventos históricos preservam o marco', () => {
    const events = Array.from({ length: 7 }, (_, index) => ({
      type: 'diet_plan_saved' as const,
      occurredAt: new Date(Date.UTC(2026, 6, 1 + index, 12)),
    }));
    const earlier = deriveNinoEvolution(PET_ID, events, new Date('2026-07-10T12:00:00.000Z'));
    const later = deriveNinoEvolution(PET_ID, events, new Date('2026-08-10T12:00:00.000Z'));

    expect(later.careCount).toBe(earlier.careCount);
    expect(later.milestone).toBe(earlier.milestone);
    expect(later.expression).toBe('resting');
  });
});
