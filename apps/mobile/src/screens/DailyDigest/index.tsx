import type { DailyDigestItem } from '@nino/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Banner, Button, EmptyState, Loading, Screen } from '@/components/ui';
import { useDailyDigest } from '@/hooks/queries/useDailyDigest';
import { useConfirmDose, useMedicationAgenda } from '@/hooks/queries/useMedications';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { track } from '@/lib/analytics';
import { petVoiceKey } from '@/lib/petVoice';
import { NinoBondCard } from '@/screens/NinoEvolution/components';
import { isNightWindow } from '@/screens/NinoEvolution/hooks';
import { useSettingsStore } from '@/stores/useSettingsStore';

import {
  AllDoneSeal,
  DigestGreeting,
  DigestMedicationCard,
  DigestRecordRow,
  DigestReminderCard,
  DiscoveryCard,
  NextCareCard,
  StageEntrance,
  dayPeriodFor,
  type MedicationDigestItem,
} from './components';
import {
  localDate,
  useDailyDigestReminder,
  useDiscoveryOfTheDay,
  useNextCare,
} from './hooks';

export function DailyDigestScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const { petId: paramPetId } = useLocalSearchParams<{ petId?: string }>();
  const currentProfile = usePetProfile();
  const petId = paramPetId ?? currentProfile.data?.id ?? '';
  const date = localDate();
  const digest = useDailyDigest(petId, date);
  const confirmDose = useConfirmDose(petId, date);
  const reminder = useDailyDigestReminder(petId);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const state = digest.data?.state;
  const allDone = state === 'complete';
  const agenda = useMedicationAgenda(allDone ? petId : '', date);
  const nextCare = useNextCare(allDone ? petId : '');
  const discovery = useDiscoveryOfTheDay(currentProfile.data?.species, currentProfile.data?.name);

  useEffect(() => {
    if (digest.data)
      track('digest_viewed', { state: digest.data.state, count: digest.data.items.length });
  }, [digest.data]);

  const now = new Date();
  const petName = currentProfile.data?.name ?? '';
  const confirmedToday = (agenda.data ?? []).filter((dose) => dose.status === 'given').length;
  const sealVariant = isNightWindow(now) ? 'night' : confirmedToday > 0 ? 'day' : 'freeDay';

  const greetingFact = !digest.data
    ? t('dailyDigest.greeting.factLoading')
    : digest.data.state === 'empty'
      ? t('dailyDigest.greeting.factEmpty')
      : digest.data.state === 'pending'
        ? t('dailyDigest.greeting.factPending', { count: digest.data.items.length })
        : petName
          ? t(petVoiceKey('dailyDigest.greeting.factComplete', petVoiceEnabled), { name: petName })
          : t('dailyDigest.greeting.factCompleteAnon');

  const completeDose = async (item: MedicationDigestItem) => {
    setConfirmingId(item.id);
    try {
      await confirmDose.mutateAsync({
        medicationId: item.medicationId,
        input: {
          scheduledAt: item.scheduledAt,
          status: 'given',
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        },
      });
      track('digest_item_completed', { kind: item.kind });
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } finally {
      setConfirmingId(null);
    }
  };

  const openSource = (item: DailyDigestItem) => {
    if (item.kind === 'immunization') {
      router.push({ pathname: '/vaccinations', params: { petId } });
    } else if (item.kind === 'weight') {
      router.push({ pathname: '/weights', params: { petId } });
    }
  };

  return (
    <Screen variant="stage" testID="daily-digest-screen" className="gap-0 p-0">
      <ScrollView contentContainerClassName="gap-5 px-6 py-6">
        {router.canGoBack() ? (
          <Button
            testID="daily-digest-back"
            variant="ghost"
            title={t('common.back')}
            onPress={() => router.back()}
          />
        ) : null}

        <DigestGreeting period={dayPeriodFor(now)} fact={greetingFact} />

        {digest.isLoading ? <Loading testID="daily-digest-loading" /> : null}
        {digest.error ? (
          <Banner tone="error" testID="daily-digest-error" message={t('dailyDigest.error')} />
        ) : null}

        {state === 'empty' ? (
          <EmptyState
            testID="daily-digest-empty"
            title={t(petVoiceKey('dailyDigest.emptyTitle', petVoiceEnabled))}
            body={t(petVoiceKey('dailyDigest.emptyBody', petVoiceEnabled))}
            ctaLabel={t('dailyDigest.emptyCta')}
            onPressCta={() => router.push('/pet-profile')}
          />
        ) : null}

        {state === 'pending' ? (
          <>
            <NinoBondCard petId={petId} />
            {digest.data?.items.map((item) =>
              item.kind === 'medication' ? (
                <DigestMedicationCard
                  key={item.id}
                  item={item}
                  now={now}
                  petVoiceEnabled={petVoiceEnabled}
                  confirming={confirmingId === item.id}
                  onConfirm={() => void completeDose(item)}
                />
              ) : (
                <DigestRecordRow
                  key={item.id}
                  item={item}
                  petVoiceEnabled={petVoiceEnabled}
                  onPress={() => openSource(item)}
                />
              )
            )}
          </>
        ) : null}

        {allDone ? (
          <>
            <StageEntrance index={0}>
              <NinoBondCard petId={petId} variant="stage" />
            </StageEntrance>
            <StageEntrance index={1}>
              <AllDoneSeal variant={sealVariant} confirmedToday={confirmedToday} />
            </StageEntrance>
            {nextCare ? (
              <StageEntrance index={2}>
                <NextCareCard
                  care={nextCare}
                  now={now}
                  onPress={() =>
                    router.push({
                      pathname: nextCare.kind === 'medication' ? '/medications' : '/vaccinations',
                      params: { petId },
                    })
                  }
                />
              </StageEntrance>
            ) : null}
            {discovery ? (
              <StageEntrance index={3}>
                <DiscoveryCard discovery={discovery} />
              </StageEntrance>
            ) : null}
          </>
        ) : null}

        <DigestReminderCard reminder={reminder} petVoiceEnabled={petVoiceEnabled} />
      </ScrollView>
    </Screen>
  );
}
