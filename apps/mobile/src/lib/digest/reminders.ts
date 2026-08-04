import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  cancelLocalReminder,
  cancelScheduledRemindersByTypes,
  scheduleDailyLocalReminder,
} from '@/lib/notifications';

const ENABLED_PREFIX = 'nino-daily-digest-enabled-v1';
const IDENTIFIER_PREFIX = 'nino-daily-digest-reminder-v1';

const enabledKey = (userId: string) => `${ENABLED_PREFIX}:${userId}`;
const identifierKey = (userId: string) => `${IDENTIFIER_PREFIX}:${userId}`;

export async function isDailyDigestReminderEnabled(userId: string): Promise<boolean> {
  return (await AsyncStorage.getItem(enabledKey(userId))) === 'true';
}

export async function enableDailyDigestReminder(input: {
  userId: string;
  petId: string;
  title: string;
  body: string;
  hour?: number;
  minute?: number;
}): Promise<void> {
  const previous = await AsyncStorage.getItem(identifierKey(input.userId));
  if (previous) await cancelLocalReminder(previous);
  await cancelScheduledRemindersByTypes([
    'daily_digest',
    'immunization_reminder',
    'medication_reminder',
    'diet_reminder',
  ]);
  const identifier = await scheduleDailyLocalReminder({
    title: input.title,
    body: input.body,
    hour: input.hour ?? 8,
    minute: input.minute ?? 0,
    data: { type: 'daily_digest', petId: input.petId },
  });
  await AsyncStorage.setItem(enabledKey(input.userId), 'true');
  await AsyncStorage.setItem(identifierKey(input.userId), identifier);
}

export async function disableDailyDigestReminder(userId: string): Promise<void> {
  const identifier = await AsyncStorage.getItem(identifierKey(userId));
  if (identifier) await cancelLocalReminder(identifier);
  await AsyncStorage.removeItem(enabledKey(userId));
  await AsyncStorage.removeItem(identifierKey(userId));
}
