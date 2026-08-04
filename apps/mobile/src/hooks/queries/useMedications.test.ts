import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

import type { Medication } from '@nino/shared';

const mockMedicationTimesForDate = jest.fn((_medication: Medication, civil: string) => {
  if (mockMedicationTimesForDate.mock.calls.length > 70) {
    throw new Error('reminder planner did not stop after filling the available slots');
  }
  return [`${civil}T12:00:00.000Z`];
});
jest.mock('@nino/shared', () => ({
  ...jest.requireActual('@nino/shared'),
  medicationTimesForDate: (...args: Parameters<typeof mockMedicationTimesForDate>) =>
    mockMedicationTimesForDate(...args),
}));

const mockApiRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    getToken: jest.fn(async () => 'token-1'),
  }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/digest/reminders', () => ({
  isDailyDigestReminderEnabled: jest.fn(async () => false),
}));

let scheduledReminderCount = 0;
const mockScheduleLocalReminder = jest.fn(async (_reminder: unknown) =>
  `notification-${++scheduledReminderCount}`
);
jest.mock('@/lib/notifications', () => ({
  cancelLocalReminder: jest.fn(async () => undefined),
  hasNotificationPermission: jest.fn(async () => true),
  scheduleLocalReminder: (reminder: unknown) => mockScheduleLocalReminder(reminder),
}));

import { dailyDigestKeys } from './useDailyDigest';
import { useConfirmDose, useCreateMedication, useMedications } from './useMedications';
import { ninoEvolutionKeys } from './useNinoEvolution';

const medication: Medication = {
  id: '019f8a00-0000-7000-8000-000000000001',
  petId: '019f8a00-0000-7000-8000-000000000002',
  name: 'Antibiótico',
  dosage: '1 comprimido',
  times: ['12:00'],
  startsAt: '2099-01-01',
  endsAt: null,
  instructions: null,
  active: true,
  createdAt: '2026-07-22T00:00:00.000Z',
  updatedAt: '2026-07-22T00:00:00.000Z',
};

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

describe('medication reminder window', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockApiRequest.mockReset();
    mockMedicationTimesForDate.mockClear();
    mockScheduleLocalReminder.mockClear();
    scheduledReminderCount = 0;
  });

  it('termina o planejamento após a dose reforçada preencher todos os slots disponíveis', async () => {
    mockApiRequest.mockResolvedValue(medication);
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useCreateMedication(medication.petId), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({
        input: {
          name: medication.name,
          dosage: medication.dosage,
          times: medication.times,
          startsAt: medication.startsAt,
        },
        copy: { title: 'Hora do remédio', body: 'Dar a dose' },
      });
    });

    const stored = await AsyncStorage.getItem(
      `nino-medication-reminders-v1:user-1:${medication.id}`,
    );
    expect(JSON.parse(stored ?? '[]')).toHaveLength(56);
    expect(mockScheduleLocalReminder).toHaveBeenCalledTimes(60);

    unmount();
    client.clear();
  });

  it('também termina ao repor a janela durante a listagem de medicações', async () => {
    mockApiRequest.mockResolvedValue([medication]);
    const client = createTestClient();
    const { result, unmount } = await renderHook(
      () => useMedications(medication.petId, { title: 'Hora do remédio', body: 'Dar a dose' }),
      { wrapper: createWrapper(client) },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const stored = await AsyncStorage.getItem(
      `nino-medication-reminders-v1:user-1:${medication.id}`,
    );
    expect(JSON.parse(stored ?? '[]')).toHaveLength(56);
    expect(mockScheduleLocalReminder).toHaveBeenCalledTimes(60);

    unmount();
    client.clear();
  });
});

describe('dose confirmation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockApiRequest.mockReset();
  });

  it('invalida o Hoje após confirmar uma dose pelo sheet', async () => {
    mockApiRequest.mockResolvedValue(undefined);
    const client = createTestClient();
    const digestKey = dailyDigestKeys.detail('user-1', medication.petId, '2026-07-22');
    // O client de teste usa gcTime 0; sem observador a entrada semeada sumiria do cache antes do
    // onSettled rodar e o assert do efeito ficaria vazio.
    client.setQueryDefaults(digestKey, { gcTime: Infinity });
    client.setQueryData(digestKey, { date: '2026-07-22' });
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');
    const { result, unmount } = await renderHook(
      () => useConfirmDose(medication.petId, '2026-07-22'),
      { wrapper: createWrapper(client) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        medicationId: medication.id,
        input: {
          scheduledAt: '2026-07-22T12:00:00.000Z',
          status: 'given',
          timezoneOffsetMinutes: 0,
        },
      });
    });

    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: dailyDigestKeys.all() }),
    );
    // Não basta a chamada: o que a #376 (critério 4) promete é o Hoje se atualizar sozinho.
    // `all()` é prefixo de `detail()`, então a entrada montada precisa ficar marcada como stale
    // — é isso que dispensa o refetch manual que a tela fazia.
    await waitFor(() =>
      expect(client.getQueryState(digestKey)?.isInvalidated).toBe(true),
    );
    unmount();
    client.clear();
  });

  // O mascote evolui com o cuidado real. Confirmar pelo sheet da notificação (#376) e confirmar
  // pelo Hoje precisam produzir o MESMO efeito — se só uma das portas invalidar a evolução, o
  // Nino fica defasado dependendo de por onde o tutor entrou.
  it('invalida a evolução do Nino após confirmar uma dose pelo sheet', async () => {
    mockApiRequest.mockResolvedValue(undefined);
    const client = createTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');
    const { result, unmount } = await renderHook(
      () => useConfirmDose(medication.petId, '2026-07-22'),
      { wrapper: createWrapper(client) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        medicationId: medication.id,
        input: {
          scheduledAt: '2026-07-22T12:00:00.000Z',
          status: 'given',
          timezoneOffsetMinutes: 0,
        },
      });
    });

    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ninoEvolutionKeys.all() }),
    );
    unmount();
    client.clear();
  });
});
