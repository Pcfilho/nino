import * as Sentry from '@sentry/react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SafeAreaView, View } from 'react-native';

import { Button, Text } from '@/components/ui';

// Convenção do Expo Router: um `ErrorBoundary` exportado ao lado do `default` do _layout raiz
// envolve TODA a árvore acima (#277) — se algo aqui dentro quebrar (fonte, provider, tela), o
// Router troca a saída inteira por este componente, fora de qualquer provider/context da árvore
// falha (SafeAreaProvider/GestureHandlerRootView/AppProviders inclusive). Por isso `SafeAreaView`
// do RN core (não react-native-safe-area-context, que espera um provider ausente aqui) e nada de
// depender de contexto que pode não ter montado. `useTranslation()` continua seguro: o i18next é
// inicializado como efeito colateral do módulo (`@/i18n`, importado por `AppProviders`) no
// carregamento do arquivo, antes de qualquer render — react-i18next cai pro singleton global sem
// precisar do `I18nextProvider`.
//
// Vive em arquivo próprio (não inline no `_layout.tsx`) por razão de teste, não só organização:
// importar `_layout.tsx` puxa `AppProviders` → billing → `react-native-purchases` →
// `@revenuecat/purchases-js-hybrid-mappings`, um pacote transitivo que o transform do Jest deste
// repo não parseia — travava/derrubava qualquer teste que importasse o layout raiz direto.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();

  // Captura uma vez por erro (#277/#276) — cold start é o alvo, mas qualquer crash de render
  // vira evento no Sentry com o retry disponível pro tutor tentar de novo sem fechar o app.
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
