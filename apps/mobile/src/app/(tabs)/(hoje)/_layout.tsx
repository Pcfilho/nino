import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export const unstable_settings = {
  initialRouteName: 'daily-digest',
};

export default function HojeLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="nino-evolution"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          title: t('ninoEvolution.screenTitle'),
        }}
      />


      <Stack.Screen
        name="vaccinations"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('vaccinations.title'),
        }}
      />
      <Stack.Screen
        name="medications"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('medications.title'),
        }}
      />
      <Stack.Screen
        name="weights"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('weights.title'),
        }}
      />

      <Stack.Screen
        name="immunization"
        options={{ headerShown: true, title: t('vaccinations.formTitle') }}
      />
      <Stack.Screen
        name="weight-entry"
        options={{ headerShown: true, title: t('weights.formTitle') }}
      />
      <Stack.Screen
        name="medication-treatment"
        options={{ headerShown: true, title: t('medications.formTitle') }}
      />
    </Stack>
  );
}
