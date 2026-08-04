import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

import type { DietPlan } from '@nino/shared';

const mockApiRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, getToken: jest.fn(async () => 'token-1') }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/digest/reminders', () => ({
  isDailyDigestReminderEnabled: jest.fn(async () => false),
}));
jest.mock('@/lib/notifications', () => ({
  cancelLocalReminder: jest.fn(async () => undefined),
  hasNotificationPermission: jest.fn(async () => true),
  scheduleDailyLocalReminder: jest.fn(async () => 'notification-1'),
}));

import { DIET_REMINDERS_STORAGE } from '@/lib/diets/reminders';

import { useDietReminderFlag, useUpdateDiet } from './useDiets';

const plan: DietPlan = {
  id: '019f8a00-0000-7000-8000-000000000001',
  petId: '019f8a00-0000-7000-8000-000000000002',
  foodName: 'Ração seca',
  portionAmount: 120,
  portionUnit: 'g',
  mealsPerDay: 1,
  times: ['08:00'],
  notes: null,
  active: true,
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-07-01T00:00:00.000Z',
};

const reminderKey = `${DIET_REMINDERS_STORAGE}:user-1:${plan.id}`;

function wrapper({ children }: { children: ReactNode }) {
  // `staleTime` espelha o do app (`lib/queryClient.ts`, 5 min) DE PROPÓSITO: é ele que faz a
  // invalidação importar. Com o default de teste (`staleTime: 0`) qualquer remontagem buscaria de
  // novo, e a cerca abaixo ficaria verde mesmo sem a invalidação — teste que passa dos dois jeitos.
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60 * 1000, retry: false } },
  });
  return React.createElement(QueryClientProvider, { client }, children);
}

describe('useDietReminderFlag (#404 regra 1: a semente assíncrona do formulário do plano)', () => {
  beforeEach(async () => {
    mockApiRequest.mockReset();
    await AsyncStorage.clear();
  });

  it('lê o disco: o interruptor de lembretes nasce do que está agendado, não de um param', async () => {
    await AsyncStorage.setItem(reminderKey, JSON.stringify(['notification-1']));

    const { result } = await renderHook(() => useDietReminderFlag(plan.id), { wrapper });

    await waitFor(() => expect(result.current.data).toBe(true));
  });

  it('sem `planId` a query não roda: criar um plano não espera leitura de disco nenhuma', async () => {
    const { result } = await renderHook(() => useDietReminderFlag(undefined), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
  });

  // O defeito que esta cerca previne é o interruptor MENTINDO: o tutor desliga os lembretes, salva,
  // reabre o mesmo plano e vê o interruptor ligado (ou o contrário) — porque o valor lido do disco
  // ficou em cache por 5 minutos. Ela roda a mutação de verdade, com `syncReminders` mexendo no
  // AsyncStorage, e observa o flag mudar sozinho depois do `onSuccess`.
  it('salvar invalida o flag: desligar lembretes e salvar derruba o valor em cache na hora', async () => {
    await AsyncStorage.setItem(reminderKey, JSON.stringify(['notification-1']));
    mockApiRequest.mockResolvedValue(plan);

    const { result } = await renderHook(
      () => ({ flag: useDietReminderFlag(plan.id), update: useUpdateDiet(plan.petId) }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.flag.data).toBe(true));

    await act(async () => {
      await result.current.update.mutateAsync({
        id: plan.id,
        input: { foodName: plan.foodName },
        reminder: { enabled: false, title: 'titulo', body: 'corpo' },
      });
    });

    // O disco já está limpo (`clearReminders` roda dentro de `syncReminders`); o que esta asserção
    // prova é que o CACHE acompanhou.
    expect(await AsyncStorage.getItem(reminderKey)).toBeNull();
    await waitFor(() => expect(result.current.flag.data).toBe(false));
  });
});
