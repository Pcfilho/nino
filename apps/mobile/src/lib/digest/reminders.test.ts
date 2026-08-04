const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => void mockStorage.set(key, value)),
  removeItem: jest.fn(async (key: string) => void mockStorage.delete(key)),
}));

const mockCancel = jest.fn(async (_identifier: string) => undefined);
const mockCancelTypes = jest.fn(async (_types: string[]) => undefined);
const mockSchedule = jest.fn(async (_input: unknown) => 'digest-notification');
jest.mock('@/lib/notifications', () => ({
  cancelLocalReminder: (identifier: string) => mockCancel(identifier),
  cancelScheduledRemindersByTypes: (types: string[]) => mockCancelTypes(types),
  scheduleDailyLocalReminder: (input: unknown) => mockSchedule(input),
}));

import {
  disableDailyDigestReminder,
  enableDailyDigestReminder,
  isDailyDigestReminderEnabled,
} from './reminders';

describe('daily digest reminder', () => {
  beforeEach(() => {
    mockStorage.clear();
    mockCancel.mockClear();
    mockCancelTypes.mockClear();
    mockSchedule.mockClear();
  });

  it('replaces individual reminders with one daily digest', async () => {
    await enableDailyDigestReminder({
      userId: 'user-1',
      petId: 'pet-1',
      title: 'Resumo',
      body: 'Cuidados de hoje',
    });

    expect(mockCancelTypes).toHaveBeenCalledWith([
      'daily_digest',
      'immunization_reminder',
      'medication_reminder',
      'diet_reminder',
    ]);
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    await expect(isDailyDigestReminderEnabled('user-1')).resolves.toBe(true);
  });

  it('cancels the daily notification when disabled', async () => {
    mockStorage.set('nino-daily-digest-enabled-v1:user-1', 'true');
    mockStorage.set('nino-daily-digest-reminder-v1:user-1', 'notification-1');

    await disableDailyDigestReminder('user-1');

    expect(mockCancel).toHaveBeenCalledWith('notification-1');
    await expect(isDailyDigestReminderEnabled('user-1')).resolves.toBe(false);
  });
});
