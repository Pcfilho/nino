import type {
  ConfirmMedicationDose,
  CreateMedicationInput,
  Medication,
  MedicationDose,
  UpdateMedication,
} from '@nino/shared';
import { medicationTimesForDate } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { dailyDigestKeys } from '@/hooks/queries/useDailyDigest';
import { ninoEvolutionKeys } from '@/hooks/queries/useNinoEvolution';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isDailyDigestReminderEnabled } from '@/lib/digest/reminders';
import { reminderAllocation } from '@/lib/medications/reminder-budget';
import {
  cancelLocalReminder,
  hasNotificationPermission,
  scheduleLocalReminder,
} from '@/lib/notifications';
import { queryKeys } from '@/lib/queryClient';

const CACHE = 'nino-medications-v1';
const AGENDA_CACHE = 'nino-medication-agenda-v1';
const OUTBOX = 'nino-dose-outbox-v1';
const REMINDERS = 'nino-medication-reminders-v1';
export const medicationKeys = {
  all: () => [...queryKeys.all, 'medications'] as const,
  list: (userId: string, petId: string) => [...medicationKeys.all(), userId, petId] as const,
  agenda: (userId: string, petId: string, date: string) =>
    [...medicationKeys.list(userId, petId), 'agenda', date] as const,
};
type OutboxItem = { petId: string; medicationId: string; input: ConfirmMedicationDose };
type ReminderEntry = { scheduledAt: string; identifiers: string[] };

const outboxKey = (userId: string) => `${OUTBOX}:${userId}`;
async function flushOutbox(userId: string, token: string) {
  const rows = JSON.parse((await AsyncStorage.getItem(outboxKey(userId))) ?? '[]') as OutboxItem[];
  const remaining: OutboxItem[] = [];
  for (const row of rows)
    try {
      await apiRequest(`/pets/${row.petId}/medications/${row.medicationId}/doses`, token, {
        method: 'POST',
        body: JSON.stringify(row.input),
      });
    } catch (error) {
      if (
        !(error instanceof ApiRequestError) ||
        error.status === 408 ||
        error.status === 429 ||
        error.status >= 500
      )
        remaining.push(row);
    }
  await AsyncStorage.setItem(outboxKey(userId), JSON.stringify(remaining));
}
async function queueDose(userId: string, row: OutboxItem) {
  const rows = JSON.parse((await AsyncStorage.getItem(outboxKey(userId))) ?? '[]') as OutboxItem[];
  const next = rows.filter(
    (item) =>
      !(item.medicationId === row.medicationId && item.input.scheduledAt === row.input.scheduledAt)
  );
  next.push(row);
  await AsyncStorage.setItem(outboxKey(userId), JSON.stringify(next));
}
async function syncMedicationReminders(
  userId: string,
  medication: Medication,
  copy: { title: string; body: string },
  allocation = 60
) {
  const replacements: string[] = [];
  try {
    const key = `${REMINDERS}:${userId}:${medication.id}`;
    const old = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as ReminderEntry[];
    // Libera os slots antigos antes de repor a janela. O teto de notificações
    // pendentes do iOS é global ao app, não por tratamento.
    await Promise.all(old.flatMap((x) => x.identifiers).map(cancelLocalReminder));
    await AsyncStorage.removeItem(key);
    if (
      (await isDailyDigestReminderEnabled(userId)) ||
      !(await hasNotificationPermission()) ||
      !medication.active
    ) {
      return;
    }
    const siblingKeys = (await AsyncStorage.getAllKeys()).filter(
      (candidate) => candidate.startsWith(`${REMINDERS}:${userId}:`) && candidate !== key
    );
    const siblingRows = await Promise.all(siblingKeys.map((candidate) => AsyncStorage.getItem(candidate)));
    const occupied = siblingRows.reduce((total, value) => {
      const entries = JSON.parse(value ?? '[]') as ReminderEntry[];
      return total + entries.reduce((sum, entry) => sum + entry.identifiers.length, 0);
    }, 0);
    // Reserva quatro slots para outros lembretes locais do app (ex.: vacinas).
    const available = Math.min(allocation, Math.max(0, 60 - occupied));
    const entries: ReminderEntry[] = [];
    let futureCount = 0;
    // iOS aceita no máximo 64 notificações pendentes. Mantemos uma janela móvel de
    // 60 doses datadas e usamos as quatro vagas restantes para reforçar a próxima.
    // Cada confirmação/refetch repõe a janela, inclusive em tratamentos contínuos.
    const firstDay = new Date(`${medication.startsAt}T12:00:00`);
    const now = new Date();
    if (firstDay < now) firstDay.setTime(now.getTime());
    for (let day = 0; replacements.length < available; day++) {
      const date = new Date(firstDay);
      date.setDate(date.getDate() + day);
      const civil = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      if (medication.endsAt && civil > medication.endsAt) break;
      const offset = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        12
      ).getTimezoneOffset();
      for (const scheduledAt of medicationTimesForDate(medication, civil, offset)) {
        const at = new Date(scheduledAt);
        if (at <= now || replacements.length >= available) continue;
        const identifiers: string[] = [];
        const delays = (futureCount === 0 ? [0, 15, 60, 180, 360] : [0]).slice(
          0,
          available - replacements.length
        );
        for (const delay of delays) {
          const identifier = await scheduleLocalReminder({
            ...copy,
            categoryIdentifier: 'medication-dose',
            at: new Date(at.getTime() + delay * 60_000),
            data: {
              type: 'medication_reminder',
              petId: medication.petId,
              medicationId: medication.id,
              scheduledAt,
            },
          });
          identifiers.push(identifier);
          replacements.push(identifier);
        }
        entries.push({ scheduledAt, identifiers });
        futureCount += 1;
      }
    }
    await AsyncStorage.setItem(key, JSON.stringify(entries));
  } catch {
    await Promise.all(replacements.map((id) => cancelLocalReminder(id).catch(() => undefined)));
    /* O CRUD remoto continua sendo a fonte de sucesso. */
  }
}

async function clearMedicationReminders(userId: string, medicationId: string) {
  try {
    const key = `${REMINDERS}:${userId}:${medicationId}`;
    const rows = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as ReminderEntry[];
    await Promise.all(rows.flatMap((row) => row.identifiers).map(cancelLocalReminder));
    await AsyncStorage.removeItem(key);
  } catch {
    /* best-effort */
  }
}
async function cancelDoseReminders(userId: string, medicationId: string, scheduledAt: string) {
  try {
    const key = `${REMINDERS}:${userId}:${medicationId}`;
    const rows = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as ReminderEntry[];
    const target = rows.find((x) => x.scheduledAt === scheduledAt);
    if (target) await Promise.all(target.identifiers.map(cancelLocalReminder));
    await AsyncStorage.setItem(
      key,
      JSON.stringify(rows.filter((x) => x.scheduledAt !== scheduledAt))
    );
  } catch {
    /* best-effort */
  }
}

export function useMedications(petId: string, reminderCopy?: { title: string; body: string }) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: medicationKeys.list(userId ?? 'anonymous', petId),
    enabled: Boolean(userId && petId),
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      try {
        await flushOutbox(userId!, token);
        const rows = await apiRequest<Medication[]>(`/pets/${petId}/medications`, token);
        await AsyncStorage.setItem(`${CACHE}:${userId}:${petId}`, JSON.stringify(rows));
        if (reminderCopy) {
          const activeCount = Math.max(1, rows.filter((row) => row.active).length);
          const allocation = reminderAllocation(activeCount);
          // Serializar evita corrida no orçamento global; a divisão impede que o
          // primeiro tratamento monopolize todos os slots.
          for (const row of rows)
            await syncMedicationReminders(userId!, row, reminderCopy, allocation);
        }
        return rows;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(`${CACHE}:${userId}:${petId}`);
        if (cached) return JSON.parse(cached) as Medication[];
        throw error;
      }
    },
  });
}
export function useMedicationAgenda(petId: string, date: string) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: medicationKeys.agenda(userId ?? 'anonymous', petId, date),
    enabled: Boolean(userId && petId),
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      try {
        await flushOutbox(userId!, token);
        const rows = await apiRequest<MedicationDose[]>(
          `/pets/${petId}/medications/agenda?date=${date}&timezoneOffsetMinutes=${new Date().getTimezoneOffset()}`,
          token
        );
        await AsyncStorage.setItem(
          `${AGENDA_CACHE}:${userId}:${petId}:${date}`,
          JSON.stringify(rows)
        );
        return rows;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(`${AGENDA_CACHE}:${userId}:${petId}:${date}`);
        if (cached) return JSON.parse(cached) as MedicationDose[];
        throw error;
      }
    },
  });
}
export function useCreateMedication(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      input,
      copy,
    }: {
      input: CreateMedicationInput;
      copy: { title: string; body: string };
    }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      const row = await apiRequest<Medication>(`/pets/${petId}/medications`, token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await syncMedicationReminders(user.id, row, copy);
      return row;
    },
    onSuccess: (row) => {
      track('medication_created', {
        pet_id: petId,
        medication_id: row.id,
        user_id: user!.id,
        has_schedule: row.times.length > 0,
      });
      void client.invalidateQueries({ queryKey: medicationKeys.list(user!.id, petId) });
    },
  });
}
export function useUpdateMedication(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      input,
      copy,
    }: {
      id: string;
      input: UpdateMedication;
      copy: { title: string; body: string };
    }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      const row = await apiRequest<Medication>(`/pets/${petId}/medications/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
      await syncMedicationReminders(user.id, row, copy);
      return row;
    },
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: medicationKeys.list(user!.id, petId) }),
  });
}
export function useDeleteMedication(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      await apiRequest(`/pets/${petId}/medications/${id}`, token, { method: 'DELETE' });
      await clearMedicationReminders(user!.id, id);
    },
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: medicationKeys.list(user!.id, petId) }),
  });
}
export function useConfirmDose(petId: string, date: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      medicationId,
      input,
    }: {
      medicationId: string;
      input: ConfirmMedicationDose;
    }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      try {
        await apiRequest(`/pets/${petId}/medications/${medicationId}/doses`, token, {
          method: 'POST',
          body: JSON.stringify(input),
        });
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        await queueDose(user.id, { petId, medicationId, input });
      }
      await cancelDoseReminders(user.id, medicationId, input.scheduledAt);
      track(input.status === 'given' ? 'dose_confirmed' : 'dose_missed', {
        pet_id: petId,
        medication_id: medicationId,
        user_id: user.id,
        scheduled_at: input.scheduledAt,
      });
      return { medicationId, ...input };
    },
    onMutate: async ({ medicationId, input }) => {
      const next = client.setQueryData<MedicationDose[]>(
        medicationKeys.agenda(user!.id, petId, date),
        (old) =>
          old?.map((dose) =>
            dose.medicationId === medicationId && dose.scheduledAt === input.scheduledAt
              ? { ...dose, status: input.status, confirmedAt: new Date().toISOString() }
              : dose
          )
      );
      if (next)
        await AsyncStorage.setItem(
          `${AGENDA_CACHE}:${user!.id}:${petId}:${date}`,
          JSON.stringify(next)
        );
    },
    // Confirmar dose tem duas portas (Hoje e o sheet da notificação, #376). A invalidação mora
    // aqui — e não na tela — pra que as duas portas produzam exatamente o mesmo efeito: agenda,
    // lista, digest e a evolução do Nino (o mascote evolui com o cuidado real; ficar defasado
    // numa das portas quebra o núcleo de retenção).
    onSettled: () => {
      void client.invalidateQueries({ queryKey: medicationKeys.agenda(user!.id, petId, date) });
      void client.invalidateQueries({ queryKey: medicationKeys.list(user!.id, petId) });
      void client.invalidateQueries({ queryKey: dailyDigestKeys.all() });
      void client.invalidateQueries({ queryKey: ninoEvolutionKeys.all() });
    },
  });
}
