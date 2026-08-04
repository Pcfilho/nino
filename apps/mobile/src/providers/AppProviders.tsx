import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { I18nextProvider } from 'react-i18next';

import i18n from '@/i18n';
import { initAnalytics, track } from '@/lib/analytics';
import { getAnonSessionId } from '@/lib/anonSession';
import {
  parseMedicationReminder,
  type MedicationReminderRoute,
} from '@/lib/medications/reminder-response';
import {
  getInitialReminderResponse,
  registerMedicationNotificationCategory,
  subscribeToReminderResponses,
} from '@/lib/notifications';
import { queryClient } from '@/lib/queryClient';
import { MedicationDoseSheet } from '@/screens/MedicationCalendar/components/MedicationDoseSheet';

import { ModuleProviders } from './module-providers';

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    initAnalytics();
    // #403: a mesma anon_session_id que o PostHog já recebe (trackWithSession) vira tag do
    // Sentry aqui — é o que deixa uma sessão do device do Paulo rastreável nos dois sistemas por
    // um id só. Tag, não breadcrumb/extra: precisa estar presa em TODO evento daquela sessão,
    // não só no próximo capture. Falha lendo o Keychain não pode impedir o boot do app.
    void getAnonSessionId()
      .then((anonSessionId) => Sentry.setTag('anon_session_id', anonSessionId))
      .catch(() => undefined);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ModuleProviders>
          <MedicationReminderCoordinator>{children}</MedicationReminderCoordinator>
        </ModuleProviders>
      </I18nextProvider>
    </QueryClientProvider>
  );
}

function MedicationReminderCoordinator({ children }: { children: React.ReactNode }) {
  const [reminder, setReminder] = useState<MedicationReminderRoute | null>(null);

  const handleReminder = useCallback(
    (data: Record<string, unknown>, source: 'initial' | 'response') => {
      if (data.type === 'daily_digest' && typeof data.petId === 'string') {
        track('digest_notification_acted', { petId: data.petId });
        router.push({ pathname: '/daily-digest', params: { petId: data.petId } });
        return;
      }
      if (data.type === 'immunization_reminder')
        track('vaccine_reminder_acted', { immunization_id: data.immunizationId });
      const medication = parseMedicationReminder(data);
      if (!medication) return;
      track('medication_reminder_acted', {
        pet_id: medication.petId,
        medication_id: medication.medicationId,
        action: medication.doseAction || 'open_sheet',
        source,
      });

      // Cold start não tem contexto anterior para revelar ao fechar a tarefa. A lei dos quatro
      // baldes fixa Hoje como aterrissagem; em background, preservamos a tela que já estava aberta.
      if (source === 'initial') {
        router.replace({ pathname: '/daily-digest', params: { petId: medication.petId } });
      }
      setReminder(medication);
    },
    [],
  );

  useEffect(() => {
    void registerMedicationNotificationCategory(
      i18n.t('medications.given'),
      i18n.t('medications.missed')
    );
    void getInitialReminderResponse()
      .then((data) => {
        if (data) handleReminder(data, 'initial');
      })
      .catch(() => undefined);
    return subscribeToReminderResponses((data) => handleReminder(data, 'response'));
  }, [handleReminder]);

  return (
    <>
      {children}
      {reminder ? (
        <MedicationDoseSheet
          reminder={reminder}
          onClose={() => setReminder(null)}
          onOpenAgenda={() => {
            setReminder(null);
            router.push({
              pathname: '/medications',
              params: {
                petId: reminder.petId,
                medicationId: reminder.medicationId,
                scheduledAt: reminder.scheduledAt,
              },
            });
          }}
        />
      ) : null}
    </>
  );
}
