import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useTranslation } from 'react-i18next';

import { sessionGateFallback, useSessionGate } from '@/auth/useSessionGate';
import { colors } from '@/constants/tokens';

export default function TabsLayout() {
  const { t } = useTranslation();
  const gate = useSessionGate();

  if (gate.status !== 'allowed') return sessionGateFallback(gate);

  return (
    <NativeTabs tintColor={colors.primary}>
      <NativeTabs.Trigger name="(hoje)">
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        <NativeTabs.Trigger.Label>{t('tabs.home')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(health)">
        <NativeTabs.Trigger.Icon sf="heart.text.square.fill" md="health_and_safety" />
        <NativeTabs.Trigger.Label>{t('tabs.health')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(dr-pet)">
        <NativeTabs.Trigger.Icon sf="stethoscope" md="chat" />
        <NativeTabs.Trigger.Label>{t('tabs.drPet')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(pet-profile)">
        <NativeTabs.Trigger.Icon sf="person.crop.circle.fill" md="person" />
        <NativeTabs.Trigger.Label>{t('tabs.profile')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
