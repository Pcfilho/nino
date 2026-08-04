import AsyncStorage from '@react-native-async-storage/async-storage';

import { hasDietReminders } from './reminders';

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => void mockStorage.set(key, value)),
  clear: jest.fn(async () => void mockStorage.clear()),
}));

describe('diet reminder preference', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('is disabled until the plan has scheduled reminder ids', async () => {
    await expect(hasDietReminders('user-1', 'plan-1')).resolves.toBe(false);

    await AsyncStorage.setItem(
      'nino-diet-reminders-v1:user-1:plan-1',
      JSON.stringify(['notification-1'])
    );

    await expect(hasDietReminders('user-1', 'plan-1')).resolves.toBe(true);
  });
});
