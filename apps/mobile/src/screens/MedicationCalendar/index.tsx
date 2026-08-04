import type { MedicationDose } from '@nino/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ListItem,
  Loading,
  Screen,
  SectionHeader,
  StatusChip,
  Text,
  type StatusChipStatus,
} from '@/components/ui';
import {
  useConfirmDose,
  useDeleteMedication,
  useMedicationAgenda,
  useMedications,
} from '@/hooks/queries/useMedications';
import { usePetProfileById } from '@/hooks/queries/usePetProfile';
import { usePermissionWarmUp } from '@/hooks/usePermissionWarmUp';
import { medicationReminderCopy } from '@/lib/medications/reminderCopy';
import {
  hasNotificationPermission,
  requestPermissions,
} from '@/lib/notifications';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const formatTime = (isoDateTime: string) =>
  new Date(isoDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Hierarquia de status da agenda (spec-02 §6, com o caminho triste da §5): `given` é o teal/menta
 * do "cuidado registrado"; `missed` é NEUTRO, nunca vermelho e nunca ✗, porque `destructive` fica
 * reservado a erro de sistema e não a comportamento do tutor (ADR 0007); dose pendente cujo
 * horário já passou vira âmbar (`due_soon`), a saliência sem culpa; pendente futura fica neutra.
 */
const doseChipStatus = (dose: MedicationDose, now: Date): StatusChipStatus => {
  if (dose.status === 'given') return 'up_to_date';
  if (dose.status === 'missed') return 'not_registered';
  return new Date(dose.scheduledAt) <= now ? 'due_soon' : 'not_registered';
};

const shiftDay = (current: string, days: number) => {
  const next = new Date(`${current}T12:00:00`);
  next.setDate(next.getDate() + days);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
};

// #404 (regra 1): a agenda NÃO hospeda mais o formulário de tratamento — ele é a rota
// `/medication-treatment`, empurrada no stack da tab Saúde. `id` ausente = novo tratamento;
// presente = editar aquele. Nem a navegação de dia nem o warm-up de permissão viajam com ele: o dia
// é a lente da agenda de doses, e o warm-up liga os lembretes da agenda inteira (ver o comentário
// de escopo em `MedicationTreatmentForm`).
const openForm = (petId: string, id?: string) =>
  router.push({ pathname: '/medication-treatment', params: id ? { petId, id } : { petId } });

export function MedicationCalendarScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  // #376: a action nativa da notificação ("Dei"/"Não dei") é resolvida pelo MedicationDoseSheet
  // em AppProviders — a agenda não recebe mais `doseAction` e não auto-confirma nada. Aqui os
  // params só posicionam o calendário na data da ocorrência (`medicationId` continua no contrato
  // da rota — AppProviders o envia — mas a tela não age sobre ele).
  const params = useLocalSearchParams<{
    petId?: string;
    medicationId?: string;
    scheduledAt?: string;
  }>();
  const petId = params.petId ?? '';
  const pet = usePetProfileById(petId);
  const [date, setDate] = useState(() => {
    if (!params.scheduledAt) return today();
    const scheduled = new Date(params.scheduledAt);
    return `${scheduled.getFullYear()}-${String(scheduled.getMonth() + 1).padStart(2, '0')}-${String(scheduled.getDate()).padStart(2, '0')}`;
  });
  const medications = useMedications(petId, medicationReminderCopy(t, petVoiceEnabled));
  const agenda = useMedicationAgenda(petId, date);
  const remove = useDeleteMedication(petId);
  const confirm = useConfirmDose(petId, date);
  // Haptic de sucesso na confirmação de dose (#157) — dispara após o registro persistir, não
  // no toque do botão, pra não celebrar uma confirmação que falhou (ex.: fila offline rejeitada).
  const confirmDoseWithHaptics = async (input: Parameters<typeof confirm.mutateAsync>[0]) => {
    const result = await confirm.mutateAsync(input);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    return result;
  };
  const confirmDose = (dose: MedicationDose, status: 'given' | 'missed') =>
    void confirmDoseWithHaptics({
      medicationId: dose.medicationId,
      input: {
        scheduledAt: dose.scheduledAt,
        status,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      },
    });
  const [notificationsReady, setNotificationsReady] = useState(false);
  const notificationWarmUp = usePermissionWarmUp('notifications');
  const { maybeShow: maybeShowNotificationWarmUp } = notificationWarmUp;
  const permissionAction = useSheetReturnStore((state) => state.permissionAction);
  const consumePermissionAction = useSheetReturnStore((state) => state.consumePermissionAction);
  useEffect(() => {
    async function checkNotificationPermission() {
      const granted = await hasNotificationPermission();
      setNotificationsReady(granted);
    }
    void checkNotificationPermission();
  }, []);
  const requestNotificationPermission = useCallback(() => {
    void requestPermissions().then((granted) => {
      setNotificationsReady(granted);
      if (granted) void medications.refetch();
    });
  }, [medications]);
  const enableReminders = () => {
    void maybeShowNotificationWarmUp().then((shown) => {
      if (shown) router.push({ pathname: '/permission-warmup', params: { kind: 'notifications', source: 'medication-calendar' } });
      else requestNotificationPermission();
    });
  };
  useEffect(() => {
    if (permissionAction?.kind !== 'notifications' || permissionAction.source !== 'medication-calendar') return;
    consumePermissionAction();
    queueMicrotask(requestNotificationPermission);
  }, [consumePermissionAction, permissionAction, requestNotificationPermission]);
  const error = medications.error ?? agenda.error ?? remove.error ?? confirm.error;
  const now = new Date();
  return (
    <Screen variant="list" testID="medication-calendar-screen" scrollTestID="medication-calendar-scroll">
      {/* #373: header saiu daqui — agora é declarado em `(tabs)/(health)/_layout.tsx` (regra
          derivada 3, docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela). */}
      <Text className="text-muted-foreground">{t('medications.subtitle')}</Text>
      {medications.isLoading || agenda.isLoading ? (
        <Loading testID="medication-calendar-loading" />
      ) : null}
      {error ? (
        <Banner tone="error" testID="medication-calendar-error" message={t('medications.error')} />
      ) : null}
      {!notificationsReady ? (
        <Button
          variant="secondary"
          testID="medication-enable-reminders"
          title={t('medications.enableReminders')}
          onPress={enableReminders}
        />
      ) : null}
      <View className="flex-row items-center justify-between gap-2">
        <Button
          variant="ghost"
          testID="medication-previous-day"
          title={t('medications.previousDay')}
          onPress={() => setDate((current) => shiftDay(current, -1))}
        />
        <Text className="font-semibold">
          {date === today() ? t('medications.today') : date}
        </Text>
        <Button
          variant="ghost"
          testID="medication-next-day"
          title={t('medications.nextDay')}
          onPress={() => setDate((current) => shiftDay(current, 1))}
        />
      </View>
      {agenda.data?.length === 0 ? (
        <EmptyState
          testID="medication-agenda-empty"
          variant="compact"
          expression="happy"
          title={t('medications.noDosesTodayTitle')}
          body={t('medications.noDosesTodayBody')}
        />
      ) : (
        agenda.data?.map((dose) => (
          <Card
            key={`${dose.medicationId}-${dose.scheduledAt}`}
            className="gap-2 overflow-hidden p-0"
            testID={`medication-dose-${dose.medicationId}`}
          >
            <ListItem
              testID={`medication-dose-row-${dose.medicationId}`}
              title={dose.medicationName}
              subtitle={`${dose.dosage} · ${formatTime(dose.scheduledAt)}`}
              icon="pills.fill"
              status={
                <StatusChip
                  testID={`medication-dose-status-${dose.medicationId}`}
                  status={doseChipStatus(dose, now)}
                  label={t(`medications.status.${dose.status}`)}
                />
              }
            />
            {dose.status === 'pending' && new Date(dose.scheduledAt) <= now ? (
              // A cor de registrar cuidado é o TEAL, nunca o laranja (spec-02 §3 e
              // `hierarquia-de-botoes.md` §5). É por isso que esta tela não renderiza nenhum
              // `primary`: o laranja é a ação de funil/navegação, e aqui a ação é cuidado feito.
              <View className="flex-row gap-2 px-4 pb-3">
                <Button
                  className="flex-1"
                  variant="confirm"
                  testID={`medication-dose-given-${dose.medicationId}`}
                  title={t('medications.given')}
                  onPress={() => confirmDose(dose, 'given')}
                />
                <Button
                  className="flex-1"
                  variant="ghost"
                  testID={`medication-dose-missed-${dose.medicationId}`}
                  title={t('medications.missed')}
                  onPress={() => confirmDose(dose, 'missed')}
                />
              </View>
            ) : null}
          </Card>
        ))
      )}
      <SectionHeader title={t('medications.treatments')} testID="medication-treatments-header" />
      {medications.data?.length === 0 ? (
        <EmptyState
          testID="medications-empty"
          tint="mint"
          expression="happy"
          title={t('medications.emptyTitle')}
          body={t('medications.emptyBody')}
          portraitUrl={pet.data?.avatarUri}
          ctaLabel={t('medications.add')}
          onPressCta={() => openForm(petId)}
        />
      ) : (
        medications.data?.map((row) => (
          <Card
            key={row.id}
            className="gap-2 overflow-hidden p-0"
            testID={`medication-card-${row.id}`}
          >
            <ListItem
              testID={`medication-row-${row.id}`}
              title={row.name}
              subtitle={`${row.dosage} · ${row.times.join(' · ')}`}
              icon="pills.fill"
              status={
                row.endsAt && row.endsAt < date ? (
                  <StatusChip
                    testID={`medication-completed-${row.id}`}
                    status="up_to_date"
                    label={t('medications.treatmentCompleted')}
                  />
                ) : undefined
              }
            />
            <View className="flex-row gap-2 px-4 pb-3">
              <Button
                className="flex-1"
                variant="secondary"
                icon="pencil"
                testID={`medication-edit-${row.id}`}
                title={t('medications.edit')}
                onPress={() => openForm(petId, row.id)}
              />
              <Button
                className="flex-1"
                variant="ghost"
                icon="trash"
                testID={`medication-delete-${row.id}`}
                title={t('medications.delete')}
                onPress={() => void remove.mutateAsync(row.id)}
              />
            </View>
          </Card>
        ))
      )}
      {medications.data?.length ? (
        // `secondary` e não `primary`: a tela que registra cuidado não renderiza laranja
        // (`padroes-de-tela.md` §9). Criar tratamento é navegação para o formulário, o gesto
        // desta tela é o teal de confirmar a dose.
        <Button
          variant="secondary"
          testID="medication-add"
          icon="plus"
          title={t('medications.add')}
          onPress={() => openForm(petId)}
        />
      ) : null}
    </Screen>
  );
}
