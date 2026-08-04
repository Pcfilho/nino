export const MEDICATION_REMINDER_LIMIT = 60;

export function reminderAllocation(activeMedicationCount: number): number {
  return Math.floor(MEDICATION_REMINDER_LIMIT / Math.max(1, activeMedicationCount));
}
