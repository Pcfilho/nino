import { router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Screen, SFSymbol, Skeleton, StatusChip, Text, type SFSymbolName } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useDiets } from '@/hooks/queries/useDiets';
import { useImmunizations } from '@/hooks/queries/useImmunizations';
import { useMedicalRecords } from '@/hooks/queries/useMedicalRecords';
import { useMedicationAgenda, useMedications } from '@/hooks/queries/useMedications';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { useWeights } from '@/hooks/queries/useWeights';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { medicationReminderCopy } from '@/lib/medications/reminderCopy';
import { useSettingsStore } from '@/stores/useSettingsStore';

import {
  dietsStatus,
  medicalHistoryStatus,
  medicationsStatus,
  vaccinationsStatus,
  weightsStatus,
  type SectionStatus,
} from './sectionStatus';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

type SectionSlot = SectionStatus | 'loading' | null;

function statusSlot(
  queries: { data?: unknown; error?: unknown }[],
  petMissing: boolean,
  derive: () => SectionStatus
): SectionSlot {
  if (queries.some((query) => query.error)) return null;
  if (queries.some((query) => query.data === undefined)) return petMissing ? null : 'loading';
  return derive();
}

export function HealthHubScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  const profile = usePetProfile();
  const petId = profile.data?.id ?? '';
  const petName = profile.data?.name ?? t('common.petFallbackName');
  const date = useMemo(() => today(), []);

  const immunizations = useImmunizations(petId);
  const medications = useMedications(petId, medicationReminderCopy(t, petVoiceEnabled));
  const agenda = useMedicationAgenda(petId, date);
  const weights = useWeights(petId);
  const diets = useDiets(petId);
  const records = useMedicalRecords(petId);

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    trackWithSession('health_hub_viewed');
  }, []);

  const petMissing = !profile.isLoading && !petId;

  return (
    <Screen variant="list" testID="health-hub-screen" scrollTestID="health-hub-scroll">
      <HubCard
        testID="health-hub-vaccinations"
        title={t('petProfile.vaccinations')}
        symbol="syringe.fill"
        tile="bg-mint-soft"
        iconColor={colors.confirm}
        slot={statusSlot([immunizations], petMissing, () =>
          vaccinationsStatus(t, immunizations.data ?? [])
        )}
        onPress={() => router.push({ pathname: '/vaccinations', params: { petId } })}
      />
      <HubCard
        testID="health-hub-medications"
        title={t('petProfile.medications')}
        symbol="pills.fill"
        tile="bg-peach-highlight"
        iconColor={colors.primary}
        slot={statusSlot([medications, agenda], petMissing, () =>
          medicationsStatus(t, { medications: medications.data ?? [], doses: agenda.data ?? [] })
        )}
        onPress={() => router.push({ pathname: '/medications', params: { petId } })}
      />
      <HubCard
        testID="health-hub-weights"
        title={t('petProfile.weights')}
        symbol="scalemass.fill"
        tile="bg-mint-glow-end"
        iconColor={colors['sage-ink']}
        slot={statusSlot([weights], petMissing, () => weightsStatus(t, weights.data ?? []))}
        onPress={() => router.push({ pathname: '/weights', params: { petId } })}
      />
      <HubCard
        testID="health-hub-diets"
        title={t('petProfile.diets')}
        symbol="fork.knife"
        tile="bg-peach-highlight"
        iconColor={colors.primary}
        slot={statusSlot([diets], petMissing, () => dietsStatus(t, diets.data ?? [], petName))}
        onPress={() => router.push({ pathname: '/diets', params: { petId } })}
      />
      <HubCard
        testID="health-hub-medical-history"
        title={t('petProfile.medicalHistory')}
        symbol="folder.fill"
        tile="bg-muted"
        iconColor={colors['ink-soft']}
        slot={statusSlot([records], petMissing, () => medicalHistoryStatus(t, records.data ?? []))}
        onPress={() => router.push({ pathname: '/medical-history', params: { petId } })}
      />
    </Screen>
  );
}

interface HubCardProps {
  testID: string;
  title: string;
  symbol: SFSymbolName;
  tile: string;
  iconColor: string;
  slot: SectionSlot;
  onPress: () => void;
}

function HubCard({ testID, title, symbol, tile, iconColor, slot, onPress }: HubCardProps) {
  const status = slot === 'loading' ? null : slot;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={status ? `${title}, ${status.label}` : title}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4"
      style={{ borderCurve: 'continuous' }}
    >
      <View className={cn('h-[46px] w-[46px] items-center justify-center rounded-[14px]', tile)}>
        <SFSymbol name={symbol} size={22} color={iconColor} />
      </View>
      <View className="flex-1 gap-2">
        <Text role="heading">{title}</Text>
        {slot === 'loading' ? (
          <Skeleton testID={`${testID}-status-loading`} className="h-[14px] w-[140px] rounded-full" />
        ) : status ? (
          <StatusChip testID={`${testID}-status`} status={status.status} label={status.label} />
        ) : null}
      </View>
      <SFSymbol name="chevron.right" size={15} color={colors['ink-mute']} />
    </Pressable>
  );
}
