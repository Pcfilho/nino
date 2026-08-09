import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestPermissions(): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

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
