import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Banner, Loading, Screen, Text } from '@/components/ui';
import { useNinoEvolution } from '@/hooks/queries/useNinoEvolution';

import { MilestoneTrail } from './components/MilestoneTrail';
import { NinoBondCard } from './components/NinoBondCard';

export function NinoEvolutionScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  const evolution = useNinoEvolution(petId);

  return (
    <Screen variant="scroll" testID="nino-evolution-screen">
      <Text className="text-sm text-ink-soft">{t('ninoEvolution.screenSubtitle')}</Text>
      <NinoBondCard petId={petId} interactive={false} variant="stage" />
      {evolution.isLoading ? <Loading testID="nino-evolution-loading" /> : null}
      {evolution.error ? (
        <Banner tone="error" testID="nino-evolution-error" message={t('ninoEvolution.error')} />
      ) : null}
      {evolution.data ? (
        <MilestoneTrail
          careCount={evolution.data.careCount}
          nextMilestone={evolution.data.nextMilestone}
        />
      ) : null}
    </Screen>
  );
}
