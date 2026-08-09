import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

const openPaywall = () => router.push({ pathname: '/paywall', params: { source: 'dr_pet_quota' } });

export interface DrPetQuotaCardProps {
  isPro: boolean;
  personaName: string;
  onPressUpgrade?: () => void;
}

export function DrPetQuotaCard({
  isPro,
  personaName,
  onPressUpgrade = openPaywall,
}: DrPetQuotaCardProps) {
  const { t } = useTranslation();

  return (
    <View className="border-t border-border bg-background px-6 pb-2 pt-3">
      <Card testID="dr-pet-quota-card" className="gap-3 border-sage/40">
        <Text className="text-sm text-foreground">
          {isPro
            ? t('drPet.quota.pro.body', { persona: personaName })
            : t('drPet.quota.free.body', { persona: personaName })}
        </Text>
        {isPro ? (
          <Text role="caption" testID="dr-pet-quota-handoff">
            {t('drPet.quota.pro.handoff')}
          </Text>
        ) : (
          <Button
            testID="dr-pet-quota-cta"
            variant="secondary"
            title={t('drPet.quota.free.cta')}
            onPress={onPressUpgrade}
          />
        )}
      </Card>
    </View>
  );
}
