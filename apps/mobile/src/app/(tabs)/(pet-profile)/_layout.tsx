import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function PetProfileLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="pet-profile"
        options={{ headerShown: true, headerLargeTitle: true, title: t('petProfile.title') }}
      />
      <Stack.Screen
        name="pet-health-export"
        options={{ headerShown: true, headerLargeTitle: true, title: t('petHealthExport.title') }}
      />

      <Stack.Screen name="pet-share" options={{ headerShown: true, headerLargeTitle: true }} />
      <Stack.Screen
        name="pet-profile-form"
        options={{ headerShown: true, title: t('petProfile.formTitle') }}
      />
      <Stack.Screen
        name="settings"
        options={{ headerShown: true, headerLargeTitle: true, title: t('settings.title') }}
      />

      <Stack.Screen name="paywall" options={{ headerShown: false }} />
    </Stack>
  );
}
