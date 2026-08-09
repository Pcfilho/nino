import type { Species } from '@nino/shared';
import { PET_SIZE_CATEGORIES, WEIGHT_BENCHMARK_VERSION, weightBenchmark } from '@nino/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SheetScreen, Text } from '@/components/ui';
import { track } from '@/lib/analytics';

export function SizeReferenceScreen() {
  const { t } = useTranslation();
  const { species: rawSpecies } = useLocalSearchParams<{ species?: string }>();
  const species: Species = rawSpecies === 'cat' ? 'cat' : 'dog';

  useEffect(() => {
    track('pet_size_reference_opened', { species, source: 'pet_profile' });
  }, [species]);

  return (
    <SheetScreen testID="size-reference-screen">
      <Text role="heading">{t('petProfile.size.referenceTitle')}</Text>
      {PET_SIZE_CATEGORIES.map((size) => (
        <View
          key={size}
          className="flex-row items-center justify-between"
          testID={`size-reference-${size}`}
        >
          <Text className="font-semibold">{t(`petProfile.size.${size}`)}</Text>
          <Text>{t('petProfile.size.referenceRange', weightBenchmark(species, size))}</Text>
        </View>
      ))}
      <Text role="caption">
        {t('petProfile.size.referenceDisclaimer', { version: WEIGHT_BENCHMARK_VERSION })}
      </Text>
    </SheetScreen>
  );
}
