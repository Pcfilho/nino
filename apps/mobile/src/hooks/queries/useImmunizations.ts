import type {
  CoreVaccinationWallet,
  CreateImmunizationInput,
  Immunization,
  UpdateImmunization,
} from '@nino/shared';
import { immunizationReminderAt } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isDailyDigestReminderEnabled } from '@/lib/digest/reminders';
import {
  cancelLocalReminder,
  requestPermissions,
  scheduleLocalReminder,
} from '@/lib/notifications';
import { queryKeys } from '@/lib/queryClient';

const CACHE_PREFIX = 'nino-immunizations-v1';
const REMINDER_PREFIX = 'nino-immunization-reminder-v1';

export const immunizationKeys = {
  all: () => [...queryKeys.all, 'immunizations'] as const,
  list: (userId: string, petId: string) => [...immunizationKeys.all(), userId, petId] as const,
  core: (userId: string, petId: string) =>
    [...immunizationKeys.all(), 'core', userId, petId] as const,
};

const cacheKey = (userId: string, petId: string) => `${CACHE_PREFIX}:${userId}:${petId}`;
const reminderKey = (userId: string, id: string) => `${REMINDER_PREFIX}:${userId}:${id}`;

async function cacheList(userId: string, petId: string, rows: Immunization[]) {
  try {
    await AsyncStorage.setItem(cacheKey(userId, petId), JSON.stringify(rows));
  } catch {
    // Offline cache is best-effort.
  }
}

async function syncReminder(
  userId: string,
  row: Immunization,
  copy: { title: string; body: string }
) {
  let replacement: string | null = null;
  try {
    const key = reminderKey(userId, row.id);
    const current = await AsyncStorage.getItem(key);
    if (!row.nextDueAt || (await isDailyDigestReminderEnabled(userId))) {
      if (current) await cancelLocalReminder(current);
      return AsyncStorage.removeItem(key);
    }
    const at = immunizationReminderAt(row.nextDueAt, row.reminderDaysBefore);
    if (at <= new Date() || !(await requestPermissions())) {
      if (current) await cancelLocalReminder(current);
      return AsyncStorage.removeItem(key);
    }
    replacement = await scheduleLocalReminder({
      ...copy,
      at,
      data: { type: 'immunization_reminder', petId: row.petId, immunizationId: row.id },
    });
    await AsyncStorage.setItem(key, replacement);
    if (current) await cancelLocalReminder(current);
  } catch {
    if (replacement) await cancelLocalReminder(replacement).catch(() => undefined);
    // A carteira já foi persistida; falha local não pode induzir retry e duplicar o registro.
  }
}

export function useImmunizations(petId: string) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const query = useQuery({
    queryKey: immunizationKeys.list(userId ?? 'anonymous', petId),
    enabled: Boolean(userId && petId),
    queryFn: async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const rows = await apiRequest<Immunization[]>(`/pets/${petId}/immunizations`, token);
        setIsOfflineFallback(false);
        await cacheList(userId!, petId, rows);
        return rows;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(cacheKey(userId!, petId));
        if (cached) {
          setIsOfflineFallback(true);
          return JSON.parse(cached) as Immunization[];
        }
        throw error;
      }
    },
  });
  return { ...query, isOfflineFallback };
}

export function useCoreVaccinationWallet(petId: string, enabled = true) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: immunizationKeys.core(userId ?? 'anonymous', petId),
    enabled: Boolean(userId && petId && enabled),
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<CoreVaccinationWallet>(`/pets/${petId}/immunizations/core`, token);
    },
  });
}

type ReminderCopy = { title: string; body: string };

export function useCreateImmunization(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      input,
      reminder,
    }: {
      input: CreateImmunizationInput;
      reminder: ReminderCopy;
    }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      const result = await apiRequest<{ immunization: Immunization }>(
        `/pets/${petId}/immunizations`,
        token,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      await syncReminder(user.id, result.immunization, reminder);
      return result.immunization;
    },
    onSuccess: (row) => {
      track('vaccine_logged', {
        pet_id: petId,
        immunization_id: row.id,
        user_id: user!.id,
        kind: row.kind,
        has_next_due_at: Boolean(row.nextDueAt),
      });
      void Promise.all([
        client.invalidateQueries({ queryKey: immunizationKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: immunizationKeys.core(user!.id, petId) }),
      ]);
    },
  });
}

export function useUpdateImmunization(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      input,
      reminder,
    }: {
      id: string;
      input: UpdateImmunization;
      reminder: ReminderCopy;
    }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      const row = await apiRequest<Immunization>(`/pets/${petId}/immunizations/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
      await syncReminder(user.id, row, reminder);
      return row;
    },
    onSuccess: () =>
      void Promise.all([
        client.invalidateQueries({ queryKey: immunizationKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: immunizationKeys.core(user!.id, petId) }),
      ]),
  });
}

export function useDeleteImmunization(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      await apiRequest<void>(`/pets/${petId}/immunizations/${id}`, token, { method: 'DELETE' });
      const key = reminderKey(user.id, id);
      try {
        const reminder = await AsyncStorage.getItem(key);
        if (reminder) await cancelLocalReminder(reminder);
        await AsyncStorage.removeItem(key);
      } catch {
        // O delete remoto define o sucesso; limpeza local é best-effort.
      }
    },
    onSuccess: () =>
      void Promise.all([
        client.invalidateQueries({ queryKey: immunizationKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: immunizationKeys.core(user!.id, petId) }),
      ]),
  });
}
