import * as Notifications from 'expo-notifications';

/**
 * Define como uma notificação se comporta quando o app está em primeiro plano.
 * No SDK 56 as flags `shouldShowBanner`/`shouldShowList` substituem o antigo
 * `shouldShowAlert` (depreciado). Chamado uma única vez no carregamento do módulo.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Pede permissão de notificações ao usuário. Retorna `true` se concedida. */
export async function requestPermissions(): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

/**
 * Agenda uma notificação local que dispara após `seconds` segundos.
 * Retorna o identificador da notificação agendada (útil para cancelar depois).
 */
export async function scheduleLocal(title: string, body: string, seconds: number): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });
}

export interface LocalReminder {
  title: string;
  body: string;
  at: Date;
  data: Record<string, string>;
  categoryIdentifier?: string;
}

/** Mecânica comum de lembrete persistente para vacina (M6) e medicação (M7). */
export async function scheduleLocalReminder(reminder: LocalReminder): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: {
      title: reminder.title,
      body: reminder.body,
      data: reminder.data,
      categoryIdentifier: reminder.categoryIdentifier,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminder.at,
    },
  });
}

export async function hasNotificationPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

export function registerMedicationNotificationCategory(givenTitle: string, missedTitle: string) {
  return Notifications.setNotificationCategoryAsync('medication-dose', [
    { identifier: 'given', buttonTitle: givenTitle },
    { identifier: 'missed', buttonTitle: missedTitle },
  ]);
}

export function cancelLocalReminder(identifier: string): Promise<void> {
  return Notifications.cancelScheduledNotificationAsync(identifier);
}

export async function cancelScheduledRemindersByTypes(types: string[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((notification) => types.includes(String(notification.content.data?.type ?? '')))
      .map((notification) => cancelLocalReminder(notification.identifier))
  );
}

export function scheduleDailyLocalReminder(
  reminder: Omit<LocalReminder, 'at'> & { hour: number; minute: number }
) {
  return Notifications.scheduleNotificationAsync({
    content: { title: reminder.title, body: reminder.body, data: reminder.data },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: reminder.hour,
      minute: reminder.minute,
    },
  });
}

export function subscribeToReminderResponses(
  listener: (data: Record<string, unknown>) => void
): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    listener({
      ...(response.notification.request.content.data ?? {}),
      actionIdentifier: response.actionIdentifier,
    });
  });
  return () => subscription.remove();
}

/** Recupera o toque que iniciou o app quando ele estava encerrado. */
export async function getInitialReminderResponse(): Promise<Record<string, unknown> | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (response) await Notifications.clearLastNotificationResponseAsync();
  return response
    ? {
        ...(response.notification.request.content.data ?? {}),
        actionIdentifier: response.actionIdentifier,
      }
    : null;
}
