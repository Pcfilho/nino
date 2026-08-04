import { immunizationReminderAt, immunizationStatusAt } from '@nino/shared';

const now = new Date('2026-07-19T12:00:00.000Z');

describe('immunization status', () => {
  it('distinguishes up to date, due soon and overdue using reminder lead time', () => {
    expect(immunizationStatusAt('2026-08-01', 7, now)).toBe('up_to_date');
    expect(immunizationStatusAt('2026-07-25', 7, now)).toBe('due_soon');
    expect(immunizationStatusAt('2026-07-18', 7, now)).toBe('overdue');
    expect(immunizationStatusAt(null, 7, now)).toBe('up_to_date');
  });

  it('calculates 09:00 local before the next dose', () => {
    const reminder = immunizationReminderAt('2026-08-01', 7);
    expect(reminder.getFullYear()).toBe(2026);
    expect(reminder.getMonth()).toBe(6);
    expect(reminder.getDate()).toBe(25);
    expect(reminder.getHours()).toBe(9);
  });
});
