jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import type { DietPlan, Immunization, MedicalRecord, Medication, MedicationDose, WeightEntry } from '@nino/shared';

import i18n from '@/i18n';

import {
  dietsStatus,
  medicalHistoryStatus,
  medicationsStatus,
  vaccinationsStatus,
  weightsStatus,
} from './sectionStatus';

// A copy real do app, não um `t` de mentira: o valor desta cerca está em provar a FRASE que o
// tutor lê (regra de tom da ADR 0007), e um `t` que devolve a chave apagaria justamente isso.
const t = (key: string, params?: Record<string, unknown>) => i18n.t(key, params ?? {});

const NOW = new Date('2026-07-22T12:00:00.000Z');

const immunization = (overrides: Partial<Immunization>): Immunization =>
  ({
    id: 'imm',
    petId: 'pet-1',
    kind: 'vaccine',
    coreVaccineKey: null,
    name: 'V10',
    product: null,
    administeredAt: '2026-01-10',
    nextDueAt: null,
    reminderDaysBefore: 7,
    notes: null,
    status: 'up_to_date',
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  }) as Immunization;

const medication = (overrides: Partial<Medication>): Medication =>
  ({
    id: 'med',
    petId: 'pet-1',
    name: 'Apoquel',
    dosage: '1 comprimido',
    times: ['18:00'],
    startsAt: '2026-07-01',
    endsAt: null,
    instructions: null,
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  }) as Medication;

const dose = (overrides: Partial<MedicationDose>): MedicationDose =>
  ({
    id: null,
    medicationId: 'med',
    petId: 'pet-1',
    medicationName: 'Apoquel',
    dosage: '1 comprimido',
    scheduledAt: '2026-07-22T21:00:00.000Z',
    status: 'pending',
    confirmedAt: null,
    ...overrides,
  }) as MedicationDose;

describe('vaccinationsStatus (spec-12 §3 — precedência pendência > em dia > vazio)', () => {
  it('vazio convida, e nunca diz "nenhum registro ainda"', () => {
    expect(vaccinationsStatus(t, [], NOW)).toEqual({
      status: 'not_registered',
      label: 'Registre a primeira vacina',
    });
  });

  it('a vencida vence a que só está próxima: uma linha só, o estado mais importante ganha', () => {
    const result = vaccinationsStatus(
      t,
      [
        immunization({ id: 'a', name: 'V10', status: 'due_soon', nextDueAt: '2026-07-27' }),
        immunization({ id: 'b', name: 'Antirrábica', status: 'overdue', nextDueAt: '2026-06-01' }),
      ],
      NOW
    );

    // `overdue` e não `destructive` na tela: o vermelho do chip é SINAL, e o texto continua fato
    // sobre a vacina, jamais sobre o tutor (ADR 0007 regra 2).
    expect(result).toEqual({ status: 'overdue', label: 'Antirrábica está vencida' });
  });

  it('conta os dias até a próxima e respeita o plural', () => {
    expect(
      vaccinationsStatus(t, [immunization({ status: 'due_soon', nextDueAt: '2026-07-27' })], NOW)
        .label
    ).toBe('V10 vence em 5 dias');
    expect(
      vaccinationsStatus(t, [immunization({ status: 'due_soon', nextDueAt: '2026-07-23' })], NOW)
        .label
    ).toBe('V10 vence em 1 dia');
    expect(
      vaccinationsStatus(t, [immunization({ status: 'due_soon', nextDueAt: '2026-07-22' })], NOW)
        .label
    ).toBe('V10 vence hoje');
  });

  it('sem pendência, a linha é o resumo em dia', () => {
    expect(
      vaccinationsStatus(t, [immunization({ id: 'a' }), immunization({ id: 'b' })], NOW)
    ).toEqual({ status: 'up_to_date', label: '2 vacinas · em dia' });
  });
});

describe('medicationsStatus', () => {
  it('sem tratamento ativo, o vazio é BOA notícia (spec-03 §3)', () => {
    expect(medicationsStatus(t, { medications: [], doses: [] }, NOW)).toEqual({
      status: 'not_registered',
      label: 'Nenhum remédio ativo 🌿',
    });
  });

  it('tratamento inativo não conta como ativo', () => {
    expect(
      medicationsStatus(t, { medications: [medication({ active: false })], doses: [] }, NOW).label
    ).toBe('Nenhum remédio ativo 🌿');
  });

  it('dose com horário passado é a pendência da seção, e vence a próxima do dia', () => {
    const result = medicationsStatus(
      t,
      {
        medications: [medication({})],
        doses: [
          dose({ scheduledAt: '2026-07-22T11:00:00.000Z' }),
          dose({ scheduledAt: '2026-07-22T23:00:00.000Z' }),
        ],
      },
      NOW
    );

    // Âmbar (`due_soon`), nunca o vermelho de `overdue`: atraso de dose é saliência, não erro de
    // sistema (spec-02 §5).
    expect(result.status).toBe('due_soon');
    expect(result.label).toMatch(/esperando$/);
  });

  it('"confirmadas" só quando TODAS foram dadas: um dia com dose perdida não é um dia confirmado', () => {
    const base = { medications: [medication({})] };
    expect(medicationsStatus(t, { ...base, doses: [dose({ status: 'given' })] }, NOW).label).toBe(
      'Doses de hoje confirmadas'
    );
    expect(
      medicationsStatus(
        t,
        { ...base, doses: [dose({ status: 'given' }), dose({ status: 'missed' })] },
        NOW
      ).label
    ).toBe('1 tratamento ativo');
  });
});

describe('weightsStatus (spec-12 §3 — fato neutro, jamais "em dia")', () => {
  const weight = (measuredAt: string, weightKg = 4.2): WeightEntry =>
    ({ id: measuredAt, petId: 'pet-1', weightKg, measuredAt, notes: null, createdAt: '', updatedAt: '' }) as WeightEntry;

  it('vazio convida', () => {
    expect(weightsStatus(t, [], NOW)).toEqual({
      status: 'not_registered',
      label: 'Registre o primeiro peso',
    });
  });

  it('mostra a idade do dado, e o tom continua neutro (sem ponto verde de "em dia")', () => {
    // O peso de 90 dias atrás é exatamente o caso da §3: a idade do fato JÁ convida, então nada
    // aqui vira `up_to_date`. Trocar por `up_to_date` faria o app dizer "em dia" sobre um dado
    // velho, que é a mentira que a spec proíbe.
    const result = weightsStatus(t, [weight('2026-04-23'), weight('2026-07-19', 4.4)], NOW);
    expect(result).toEqual({ status: 'not_registered', label: '4.4 kg · há 3 dias' });
    expect(weightsStatus(t, [weight('2026-07-22')], NOW).label).toBe('4.2 kg · hoje');
  });
});

describe('dietsStatus e medicalHistoryStatus', () => {
  const plan = (overrides: Partial<DietPlan>): DietPlan =>
    ({
      id: 'diet',
      petId: 'pet-1',
      foodName: 'Ração',
      portionAmount: 120,
      portionUnit: 'g',
      mealsPerDay: 2,
      times: ['07:00', '19:00'],
      notes: null,
      active: true,
      createdAt: '',
      updatedAt: '',
      ...overrides,
    }) as DietPlan;

  const record = (occurredAt: string): MedicalRecord =>
    ({
      id: occurredAt,
      petId: 'pet-1',
      type: 'exam',
      title: 'Hemograma',
      occurredAt,
      notes: null,
      attachments: [],
      createdAt: '',
      updatedAt: '',
    }) as MedicalRecord;

  it('plano ativo vira "em dia" com o número de refeições', () => {
    expect(dietsStatus(t, [plan({})], 'Bento')).toEqual({
      status: 'up_to_date',
      label: 'Plano ativo · 2 refeições por dia',
    });
  });

  it('sem plano ativo, o convite chama o pet pelo nome', () => {
    expect(dietsStatus(t, [plan({ active: false })], 'Bento').label).toBe(
      'Monte a rotina do Bento'
    );
  });

  it('histórico mostra o registro mais recente, e o vazio promete o lugar', () => {
    expect(medicalHistoryStatus(t, []).label).toBe('Consultas e exames num só lugar');

    // Mês/ano formatados pela MESMA primitiva da tela (`toLocaleDateString` ancorado em UTC, como
    // no #232) — a asserção é sobre QUAL registro fala pela seção, não sobre o formato do locale
    // da máquina que roda o teste.
    const monthYear = (isoDate: string) =>
      new Date(`${isoDate}T00:00:00.000Z`).toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    const result = medicalHistoryStatus(t, [record('2026-01-15'), record('2026-05-02')]);

    expect(result.label).toBe(`Último registro em ${monthYear('2026-05-02')}`);
    expect(result.label).not.toContain(monthYear('2026-01-15'));
    expect(result.status).toBe('not_registered');
  });
});
