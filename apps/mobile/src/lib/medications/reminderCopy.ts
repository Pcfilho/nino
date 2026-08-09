import { petVoiceKey } from '@/lib/petVoice';

export const medicationReminderCopy = (
  t: (key: string) => string,
  petVoiceEnabled: boolean
) => ({
  title: t(petVoiceKey('medications.reminderTitle', petVoiceEnabled)),
  body: t(petVoiceKey('medications.reminderGenericBody', petVoiceEnabled)),
});
