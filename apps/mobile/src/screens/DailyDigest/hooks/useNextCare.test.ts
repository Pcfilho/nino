import type { Immunization, Medication } from '@nino/shared';

import { nextCareFrom } from './useNextCare';

const NOW = new Date(2026, 6, 29, 9, 0, 0);

const medication = (overrides: Partial<Medication> = {}): Medication =>
  ({
    id: '018f47e2-7d9a-7f21-a506-4b6be6f27ac1',
    petId: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
    name: 'Apoquel',
    dosage: '16mg',
    times: ['08:00'],
    startsAt: '2026-07-01',
    endsAt: null,
    instructions: null,
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  }) as Medication;

const immunization = (nextDueAt: string | null, name = 'V10'): Immunization =>
  ({ id: 'imm-1', name, nextDueAt }) as Immunization;

describe('próximo cuidado — o mais próximo no tempo, seja dose ou vacina (spec-11 §5)', () => {
  it('a dose de hoje mais tarde vence a vacina de amanhã', () => {
    const next = nextCareFrom(
      [medication({ times: ['08:00', '20:00'] })],
      [immunization('2026-07-30')],
      NOW
    );

    expect(next).toEqual({ kind: 'medication', name: 'Apoquel', at: new Date(2026, 6, 29, 20, 0) });
  });

  it('a vacina vence quando a próxima dose só cai amanhã', () => {
    const next = nextCareFrom([medication()], [immunization('2026-07-30')], NOW);

    // A dose das 08:00 de hoje já passou, então a próxima é 30/07 às 08:00; a vacina do dia 30
    // começa à meia-noite e chega antes.
    expect(next).toEqual({ kind: 'immunization', name: 'V10', at: new Date(2026, 6, 30) });
  });

  it('vacina sem data e tratamento inativo não são futuro nenhum', () => {
    const next = nextCareFrom([medication({ active: false })], [immunization(null)], NOW);

    expect(next).toBeNull();
  });

  it('vacina que vence HOJE não é "próximo cuidado": ou já é pendência, ou já foi resolvida', () => {
    const next = nextCareFrom([], [immunization('2026-07-29')], NOW);

    expect(next).toBeNull();
  });

  it('tratamento encerrado antes de hoje não ressuscita no card', () => {
    const next = nextCareFrom([medication({ endsAt: '2026-07-28' })], [], NOW);

    expect(next).toBeNull();
  });
});
