export type MedicationReminderRoute = {
  petId: string;
  medicationId: string;
  scheduledAt: string;
  doseAction: 'given' | 'missed' | '';
};

export function parseMedicationReminder(
  data: Record<string, unknown>
): MedicationReminderRoute | null {
  if (
    data.type !== 'medication_reminder' ||
    typeof data.petId !== 'string' ||
    typeof data.medicationId !== 'string' ||
    typeof data.scheduledAt !== 'string' ||
    Number.isNaN(Date.parse(data.scheduledAt))
  )
    return null;
  return {
    petId: data.petId,
    medicationId: data.medicationId,
    scheduledAt: data.scheduledAt,
    doseAction:
      data.actionIdentifier === 'given' || data.actionIdentifier === 'missed'
        ? data.actionIdentifier
        : '',
  };
}
