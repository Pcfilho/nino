import * as Sentry from '@sentry/react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SafeAreaView, View } from 'react-native';

import { Button, Text } from '@/components/ui';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-background px-6" testID="error-boundary">
      <Text className="text-center text-2xl font-bold text-foreground">{t('errorBoundary.title')}</Text>
      <Text className="mt-3 text-center text-base text-muted-foreground">{t('errorBoundary.body')}</Text>
      <View className="mt-6">
        <Button testID="error-boundary-retry" title={t('errorBoundary.retry')} onPress={() => void retry()} />
      </View>
    </SafeAreaView>
  );
}
