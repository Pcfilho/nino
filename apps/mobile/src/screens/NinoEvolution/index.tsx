import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Banner, Loading, Screen, Text } from '@/components/ui';
import { useNinoEvolution } from '@/hooks/queries/useNinoEvolution';

import { MilestoneTrail } from './components/MilestoneTrail';
import { NinoBondCard } from './components/NinoBondCard';

export function NinoEvolutionScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId?: string }>();
  // A MESMA query do card (React Query deduplica): a tela precisa de `careCount`/`nextMilestone`
  // para a trilha, que é informação de jornada e não cabe dentro do card do vínculo.
  const evolution = useNinoEvolution(petId);

  return (
    // #373: header saiu daqui — é declarado em `(tabs)/(hoje)/_layout.tsx` (regra derivada 3,
    // docs/design/navegacao.md §2.1: headerShown é do _layout, nunca da tela). `variant="scroll"`
    // é a variante de conteúdo sob header nativo, e é ela que traz o
    // `contentInsetAdjustmentBehavior` que o headerLargeTitle exige.
    <Screen variant="scroll" testID="nino-evolution-screen">
      <Text className="text-sm text-ink-soft">{t('ninoEvolution.screenSubtitle')}</Text>
      {/* Não interativo de propósito: esta É a tela para onde o card empurra. */}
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
