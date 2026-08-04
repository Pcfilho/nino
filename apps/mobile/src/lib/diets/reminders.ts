import AsyncStorage from '@react-native-async-storage/async-storage';

export const DIET_REMINDERS_STORAGE = 'nino-diet-reminders-v1';

export async function hasDietReminders(userId: string, planId: string): Promise<boolean> {
  try {
    const ids = JSON.parse(
      (await AsyncStorage.getItem(`${DIET_REMINDERS_STORAGE}:${userId}:${planId}`)) ?? '[]'
    ) as string[];
    return ids.length > 0;
  } catch {
    return false;
  }
}
