import { parseMedicationReminder } from './reminder-response';

describe('parseMedicationReminder', () => {
  it('preserves the exact occurrence across midnight', () => {
    expect(
      parseMedicationReminder({
        type: 'medication_reminder',
        petId: 'pet-1',
        medicationId: 'med-1',
        scheduledAt: '2026-07-19T23:59:00.000Z',
        actionIdentifier: 'given',
      })
    ).toEqual({
      petId: 'pet-1',
      medicationId: 'med-1',
      scheduledAt: '2026-07-19T23:59:00.000Z',
      doseAction: 'given',
    });
  });

  it('rejects an ambiguous recurring reminder without an occurrence', () => {
    expect(
      parseMedicationReminder({
        type: 'medication_reminder',
        petId: 'pet-1',
        medicationId: 'med-1',
        scheduleTime: '23:59',
      })
    ).toBeNull();
  });
});
