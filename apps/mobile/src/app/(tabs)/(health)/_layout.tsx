import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function HealthLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="health"
        options={{ headerShown: true, headerLargeTitle: true, title: t('health.title') }}
      />
      <Stack.Screen
        name="vaccinations"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('vaccinations.backTitle'),
          title: t('vaccinations.title'),
        }}
      />
      <Stack.Screen
        name="medications"
        options={{ headerShown: true, headerLargeTitle: true, title: t('medications.title') }}
      />
      <Stack.Screen
        name="weights"
        options={{ headerShown: true, headerLargeTitle: true, title: t('weights.title') }}
      />
      <Stack.Screen
        name="diets"
        options={{ headerShown: true, headerLargeTitle: true, title: t('diets.title') }}
      />
      <Stack.Screen
        name="medical-history"
        options={{ headerShown: true, headerLargeTitle: true, title: t('medicalHistory.title') }}
      />
      <Stack.Screen
        name="weight-entry"
        options={{ headerShown: true, title: t('weights.formTitle') }}
      />
      <Stack.Screen
        name="medical-record"
        options={{ headerShown: true, title: t('medicalHistory.formTitle') }}
      />
      <Stack.Screen
        name="immunization"
        options={{ headerShown: true, title: t('vaccinations.formTitle') }}
      />
      <Stack.Screen
        name="diet-plan"
        options={{ headerShown: true, title: t('diets.formTitle') }}
      />
      <Stack.Screen
        name="medication-treatment"
        options={{ headerShown: true, title: t('medications.formTitle') }}
      />
    </Stack>
  );
}
