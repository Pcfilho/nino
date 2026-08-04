import type { CreateDietPlanInput, DietPlan, UpdateDietPlan } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { DIET_REMINDERS_STORAGE, hasDietReminders } from '@/lib/diets/reminders';
import { isDailyDigestReminderEnabled } from '@/lib/digest/reminders';
import { cancelLocalReminder, hasNotificationPermission, scheduleDailyLocalReminder } from '@/lib/notifications';
import { queryKeys } from '@/lib/queryClient';

const CACHE = 'nino-diets-v1';
const REMINDERS = DIET_REMINDERS_STORAGE;
export { hasDietReminders };
export const dietKeys = {
  all: () => [...queryKeys.all, 'diets'] as const,
  list: (userId: string, petId: string) => [...dietKeys.all(), userId, petId] as const,
  reminderFlag: (userId: string, planId: string) =>
    [...dietKeys.all(), 'reminder-flag', userId, planId] as const,
};

async function clearReminders(userId: string, planId: string) {
  const key = `${REMINDERS}:${userId}:${planId}`;
  try {
    const ids = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as string[];
    await Promise.all(ids.map(cancelLocalReminder));
    await AsyncStorage.removeItem(key);
  } catch {
    // Lembretes são best-effort; o plano remoto continua sendo a fonte de verdade.
  }
}

async function syncReminders(
  userId: string,
  plan: DietPlan,
  enabled: boolean,
  copy: { title: string; body: string }
) {
  await clearReminders(userId, plan.id);
  if (
    !enabled ||
    !plan.active ||
    (await isDailyDigestReminderEnabled(userId)) ||
    !(await hasNotificationPermission())
  )
    return;
  const ids: string[] = [];
  try {
    for (const time of plan.times) {
      const [hour, minute] = time.split(':').map(Number) as [number, number];
      ids.push(await scheduleDailyLocalReminder({ ...copy, hour, minute, data: { type: 'diet_reminder', petId: plan.petId, dietPlanId: plan.id } }));
    }
    await AsyncStorage.setItem(`${REMINDERS}:${userId}:${plan.id}`, JSON.stringify(ids));
  } catch {
    await Promise.all(ids.map((id) => cancelLocalReminder(id).catch(() => undefined)));
  }
}

export function useDiets(petId: string) {
  const { user, getToken } = useAuth();
  return useQuery({
    queryKey: dietKeys.list(user?.id ?? 'anonymous', petId),
    enabled: Boolean(user && petId),
    queryFn: async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const rows = await apiRequest<DietPlan[]>(`/pets/${petId}/diets`, token);
        await AsyncStorage.setItem(`${CACHE}:${user!.id}:${petId}`, JSON.stringify(rows));
        return rows;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(`${CACHE}:${user!.id}:${petId}`);
        if (cached) return JSON.parse(cached) as DietPlan[];
        throw error;
      }
    },
  });
}

// #404 (regra 1): o interruptor "lembretes" do formulário não é campo do plano — é uma leitura de
// DISCO (`hasDietReminders`, AsyncStorage). Enquanto o formulário era estado local da lista, o
// `edit()` da lista fazia `await hasDietReminders(...)` ANTES de mostrar o form, e por isso o
// interruptor já nascia certo. Numa rota própria essa espera precisa de um lugar, e o lugar é o
// mesmo mecanismo do resto da semente: uma query. Assim a rota tem UMA condição de "semente em
// mãos" (registro + interruptor) e nenhum `useEffect` que sobrescreve o que o tutor já tocou.
//
// `staleTime` global é 5 min (`lib/queryClient.ts`), então esta query PRECISA ser invalidada pelas
// mutações: salvar liga/desliga lembretes no disco, e sem a invalidação reabrir o mesmo plano
// dentro da janela mostraria o interruptor mentindo. As três `onSuccess` abaixo fazem isso.
export function useDietReminderFlag(planId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: dietKeys.reminderFlag(user?.id ?? 'anonymous', planId ?? ''),
    enabled: Boolean(user && planId),
    queryFn: () => hasDietReminders(user!.id, planId!),
  });
}

type ReminderOptions = { enabled: boolean; title: string; body: string };

export function useCreateDiet(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, reminder }: { input: CreateDietPlanInput; reminder: ReminderOptions }) => {
      const token = await getToken();
      if (!token || !user) throw new Error('authenticated user required');
      const row = await apiRequest<DietPlan>(`/pets/${petId}/diets`, token, { method: 'POST', body: JSON.stringify(input) });
      await syncReminders(user.id, row, reminder.enabled, reminder);
      return row;
    },
    onSuccess: (row) => {
      track('diet_plan_saved', { pet_id: petId, diet_id: row.id, user_id: user!.id });
      void Promise.all([
        client.invalidateQueries({ queryKey: dietKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: dietKeys.reminderFlag(user!.id, row.id) }),
      ]);
    },
  });
}

export function useUpdateDiet(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input, reminder }: { id: string; input: UpdateDietPlan; reminder: ReminderOptions }) => {
      const token = await getToken();
      if (!token || !user) throw new Error('authenticated user required');
      const row = await apiRequest<DietPlan>(`/pets/${petId}/diets/${id}`, token, { method: 'PATCH', body: JSON.stringify(input) });
      await syncReminders(user.id, row, reminder.enabled, reminder);
      return row;
    },
    onSuccess: (row) => {
      track('diet_plan_saved', { pet_id: petId, diet_id: row.id, user_id: user!.id });
      void Promise.all([
        client.invalidateQueries({ queryKey: dietKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: dietKeys.reminderFlag(user!.id, row.id) }),
      ]);
    },
  });
}

export function useDeleteDiet(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token || !user) throw new Error('authenticated user required');
      await apiRequest(`/pets/${petId}/diets/${id}`, token, { method: 'DELETE' });
      await clearReminders(user.id, id);
    },
    onSuccess: (_data, id) =>
      void Promise.all([
        client.invalidateQueries({ queryKey: dietKeys.list(user!.id, petId) }),
        client.invalidateQueries({ queryKey: dietKeys.reminderFlag(user!.id, id) }),
      ]),
  });
}
