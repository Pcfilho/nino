import type { PetProfile } from '@nino/shared';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';
import {
  ShareCard,
  type ShareCardFormat,
} from '@/screens/Capture/components/ShareCard';
import { type PetShareTemplate } from '@/stores/useSheetReturnStore';

// Reexportado, não redeclarado: `PetShareTemplate` é canônico em `useSheetReturnStore` desde a
// conversão do `SharePickerSheet` em rota — o marcador de retorno do sheet carrega este mesmo
// tipo (ver `PetShareChoice`), e dois tipos `'identity' | 'birthday'` de nomes iguais em arquivos
// diferentes divergem silenciosamente no primeiro refactor.
export type { PetShareTemplate };

interface PetShareCardProps {
  pet: PetProfile;
  portraitUrl: string;
  format: ShareCardFormat;
  template: PetShareTemplate;
}

function QrPlaceholder() {
  const cells = [1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0];
  return (
    <View
      accessibilityRole="image"
      className="h-14 w-14 flex-row flex-wrap rounded-sm bg-background p-1"
      testID="pet-rg-qr-placeholder"
    >
      {cells.map((filled, index) => (
        <View key={index} className={filled ? 'h-3 w-3 bg-night' : 'h-3 w-3 bg-background'} />
      ))}
    </View>
  );
}

export const PetShareCard = forwardRef<View, PetShareCardProps>(function PetShareCard(
  { pet, portraitUrl, format, template },
  ref
) {
  const { t } = useTranslation();

  return (
    <ShareCard ref={ref} portraitUrl={portraitUrl} format={format}>
      {template === 'identity' ? (
        <View
          className="absolute inset-x-4 top-4 rounded-card border border-background/40 bg-night/70 p-4"
          testID="pet-rg-card"
        >
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-1">
              <Text className="text-xs font-bold uppercase tracking-widest text-brand-peach">
                {t('petShare.identity.eyebrow')}
              </Text>
              <Text className="text-2xl font-bold text-background">{pet.name}</Text>
              <Text className="text-sm text-background">
                {t(`petProfile.species.${pet.species}`)} ·{' '}
                {pet.breed ?? t('petProfile.unknownBreed')}
              </Text>
              <Text className="text-xs text-background">
                {t('petShare.identity.birthdate', {
                  date: pet.birthdate ?? t('petProfile.birthdateUnknown'),
                })}
              </Text>
            </View>
            <QrPlaceholder />
          </View>
        </View>
      ) : (
        <View
          className="absolute inset-x-4 top-4 items-center rounded-card border border-background/40 bg-night/70 p-5"
          testID="pet-birthday-card"
        >
          <Text className="text-4xl">🎉</Text>
          <Text className="mt-2 text-center text-2xl font-bold text-background">
            {t('petShare.birthday.cardTitle', { name: pet.name })}
          </Text>
          <Text className="mt-1 text-center text-sm text-background">
            {t('petShare.birthday.cardBody')}
          </Text>
        </View>
      )}
    </ShareCard>
  );
});
