import type { MedicationDose } from '@nino/shared';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, BottomSheet, Button, Card, Loading, Text } from '@/components/ui';
import {
  useConfirmDose,
  useMedicationAgenda,
} from '@/hooks/queries/useMedications';
import type { MedicationReminderRoute } from '@/lib/medications/reminder-response';
import { petVoiceKey } from '@/lib/petVoice';
import { useSettingsStore } from '@/stores/useSettingsStore';

interface MedicationDoseSheetProps {
  reminder: MedicationReminderRoute;
  onClose: () => void;
  onOpenAgenda: () => void;
}

function localDate(scheduledAt: string) {
  const date = new Date(scheduledAt);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function MedicationDoseSheet({
  reminder,
  onClose,
  onOpenAgenda,
}: MedicationDoseSheetProps) {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const date = useMemo(() => localDate(reminder.scheduledAt), [reminder.scheduledAt]);
  const agenda = useMedicationAgenda(reminder.petId, date);
  const confirm = useConfirmDose(reminder.petId, date);
  const [actionFailed, setActionFailed] = useState(false);
  const handledActionRef = useRef<string | null>(null);
  const occurrenceKey = `${reminder.medicationId}:${reminder.scheduledAt}:${reminder.doseAction}`;
  const dose = agenda.data?.find(
    (item) =>
      item.medicationId === reminder.medicationId &&
      item.scheduledAt === reminder.scheduledAt,
  );

  const confirmDose = useCallback(
    async (status: 'given' | 'missed') => {
      await confirm.mutateAsync({
        medicationId: reminder.medicationId,
        input: {
          scheduledAt: reminder.scheduledAt,
          status,
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        },
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
      onClose();
    },
    [confirm, onClose, reminder.medicationId, reminder.scheduledAt],
  );

  // #98: a action nativa já declarou a decisão. Ela confirma direto, sem abrir o sheet;
  // tocar no corpo (doseAction vazio) é que abre a tarefa focada da #376.
  useEffect(() => {
    if (!reminder.doseAction || handledActionRef.current === occurrenceKey) return;
    handledActionRef.current = occurrenceKey;
    void confirmDose(reminder.doseAction).catch(() => {
      setActionFailed(true);
    });
  }, [confirmDose, occurrenceKey, reminder.doseAction]);

  const visible = reminder.doseAction === '' || actionFailed;

  return (
    <BottomSheet
      visible={visible}
      height={500}
      onClose={() => {
        if (!confirm.isPending) onClose();
      }}
    >
      <View className="flex-1 gap-3 pb-6" testID="medication-dose-sheet">
        <Text role="heading" className="text-center">
          {t(petVoiceKey('medications.reminderTitle', petVoiceEnabled))}
        </Text>

        {agenda.isLoading ? (
          <Loading testID="medication-dose-sheet-loading" />
        ) : (
          <DoseSummary dose={dose} petVoiceEnabled={petVoiceEnabled} />
        )}

        {agenda.error || confirm.error || actionFailed ? (
          <Banner
            tone="error"
            testID="medication-dose-sheet-error"
            message={t('medications.error')}
          />
        ) : null}

        <View className="mt-auto gap-2">
          {/* Teal, nunca laranja: confirmar dose é registrar cuidado (spec-02 §3, a estreia da
              cor semântica `confirm`), e por isso esta superfície não tem nenhum `primary`. */}
          <Button
            testID="medication-dose-sheet-given"
            variant="confirm"
            title={t('medications.given')}
            loading={confirm.isPending}
            disabled={confirm.isPending}
            onPress={() => void confirmDose('given')}
          />
          {/* "Não deu hoje" é ghost (spec-02 §6): registro honesto, acessível, mas nunca
              competindo com o confirmar. */}
          <Button
            testID="medication-dose-sheet-missed"
            title={t('medications.missed')}
            variant="ghost"
            disabled={confirm.isPending}
            onPress={() => void confirmDose('missed')}
          />
          <Button
            testID="medication-dose-sheet-open-agenda"
            title={t('medications.viewAgenda')}
            variant="ghost"
            disabled={confirm.isPending}
            onPress={onOpenAgenda}
          />
          <Button
            testID="medication-dose-sheet-cancel"
            title={t('common.cancel')}
            variant="ghost"
            disabled={confirm.isPending}
            onPress={onClose}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

function DoseSummary({
  dose,
  petVoiceEnabled,
}: {
  dose: MedicationDose | undefined;
  petVoiceEnabled: boolean;
}) {
  const { t } = useTranslation();
  if (!dose) {
    return (
      <Card className="gap-2" testID="medication-dose-sheet-summary">
        <Text className="text-center text-muted-foreground">
          {t(petVoiceKey('medications.reminderGenericBody', petVoiceEnabled))}
        </Text>
      </Card>
    );
  }
  return (
    <Card className="items-center gap-2" testID="medication-dose-sheet-summary">
      <Text role="heading">{dose.medicationName}</Text>
      <Text className="text-muted-foreground">{dose.dosage}</Text>
      <Text className="font-semibold">
        {new Date(dose.scheduledAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </Text>
    </Card>
  );
}
