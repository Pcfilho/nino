import { petVoiceKey } from '@/lib/petVoice';

// A copy GENÉRICA de lembrete de medicação — a que `useMedications` usa para (re)agendar os
// lembretes de TODOS os tratamentos quando o fetch responde (`useMedications.ts`, `reminderCopy`).
//
// Ela mora aqui, e não na tela, porque ganhou um segundo chamador no #404 (regra 1): a agenda
// (`/medications`) e o formulário em rota própria (`/medication-treatment`) compartilham a mesma
// `queryKey`, então QUALQUER um dos dois pode ser quem dispara o fetch (cold start por deep link
// cai no formulário). Uma das pontas passando `undefined` deixaria os lembretes sem reagendar até
// o próximo fetch de verdade — até 5 minutos de `staleTime` depois, e sem sintoma na tela.
export const medicationReminderCopy = (
  t: (key: string) => string,
  petVoiceEnabled: boolean
) => ({
  title: t(petVoiceKey('medications.reminderTitle', petVoiceEnabled)),
  body: t(petVoiceKey('medications.reminderGenericBody', petVoiceEnabled)),
});
