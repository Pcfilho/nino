import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';

import { curiositySlugForBreed } from '../breedCuriosity';

export interface BreedCuriosityProps {
  breed: string | null;
  species: Species | null;
}

export function BreedCuriosity({ breed, species }: BreedCuriosityProps) {
  const { t } = useTranslation();
  const slug = curiositySlugForBreed(breed, species);
  if (!slug) return null;

  return (
    <View
      className="rounded-card border border-border bg-mint-soft px-4 py-3"
      style={{ borderCurve: 'continuous' }}
      testID="breed-curiosity"
    >
      <Text className="text-sm text-sage-ink">{t(`ninoInterview.curiosities.${slug}`)}</Text>
    </View>
  );
}
