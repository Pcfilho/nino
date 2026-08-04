import { MEDICATION_REMINDER_LIMIT, reminderAllocation } from './reminder-budget';

describe('medication reminder budget', () => {
  it('shares the global budget across treatments', () => {
    const allocation = reminderAllocation(2);
    expect(allocation).toBe(30);
    expect(allocation * 2).toBeLessThanOrEqual(MEDICATION_REMINDER_LIMIT);
  });

  it('never exceeds the global limit with many treatments', () => {
    expect(reminderAllocation(100) * 100).toBeLessThanOrEqual(MEDICATION_REMINDER_LIMIT);
  });
});
