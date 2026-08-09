import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  Button,
  Card,
  NinoGuide,
  Screen,
  SectionHeader,
  SFSymbol,
  Text,
  type SFSymbolName,
} from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

const PLAN_ITEMS: { key: 'routine' | 'dose' | 'weight' | 'drPet'; icon: SFSymbolName }[] = [
  { key: 'routine', icon: 'heart.text.square.fill' },
  { key: 'dose', icon: 'bell.badge.fill' },
  { key: 'weight', icon: 'scalemass.fill' },
  { key: 'drPet', icon: 'stethoscope' },
];

export function PlanScreen() {
  const { t } = useTranslation();
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    trackWithSession('plan_viewed');
  }, []);

  return (
    <Screen variant="stage" testID="plan-screen" className="gap-0 p-0">
      <ScrollView className="flex-1" contentContainerClassName="gap-5 px-6 py-6">
        <Text role="title" className="text-center">
          {t('plan.title', { name })}
        </Text>
        <View className="w-full items-center">
          <NinoGuide
            variant="stage"
            expression="happy"
            message={t('plan.intro', { name })}
            testID="plan-nino-guide"
          />
        </View>

        <SectionHeader title={t('plan.sectionTitle')} testID="plan-section-header" />

        <View className="gap-3">
          {PLAN_ITEMS.map((item) => (
            <Card
              key={item.key}
              className="flex-row items-center gap-3"
              testID={`plan-item-${item.key}`}
            >
              <SFSymbol
                name={item.icon}
                color={colors.primary}
                fallback={<Text className="text-2xl">🐾</Text>}
              />
              <View className="flex-1">
                <Text className="font-bold text-foreground">{t(`plan.item.${item.key}.title`)}</Text>
                <Text className="mt-1 text-sm text-muted-foreground">
                  {t(`plan.item.${item.key}.body`, { name })}
                </Text>
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>

      <View className="px-6 pb-2 pt-3">
        <Button
          testID="plan-continue"
          size="lg"
          title={t('plan.cta')}
          onPress={() => router.replace('/')}
        />
      </View>
    </Screen>
  );
}
