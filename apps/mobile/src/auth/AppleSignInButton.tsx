import { useSignInWithApple } from '@clerk/expo/apple';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Loading, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

const APPLE_BUTTON_HEIGHT = 56;

interface AppleSignInButtonProps {
  context: 'signin' | 'signup';
  onSuccess: () => void;
}

export function AppleSignInButton({ context, onSuccess }: AppleSignInButtonProps) {
  const { t } = useTranslation();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function fail(detail: string) {
    setError(t(`auth.${context}.apple.error`));
    trackWithSession(`${context}_apple_failed`, { detail });
  }

  async function handlePress() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { createdSessionId, setActive } = await startAppleAuthenticationFlow();
      if (!createdSessionId || !setActive) {
        return;
      }
      await setActive({ session: createdSessionId });
      trackWithSession(`${context}_apple_completed`);
      onSuccess();
    } catch (thrown) {
      const code =
        thrown && typeof thrown === 'object' && 'code' in thrown ? String(thrown.code) : undefined;
      if (code === 'ERR_REQUEST_CANCELED') return;
      fail(thrown instanceof Error ? thrown.message : String(thrown));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-3">
        <View className="h-px flex-1 bg-border" />
        <Text className="text-xs font-semibold uppercase text-muted-foreground">
          {t(`auth.${context}.apple.orSeparator`)}
        </Text>
        <View className="h-px flex-1 bg-border" />
      </View>

      {error ? (
        <Text className="text-destructive" testID={`${context}-apple-error`}>
          {error}
        </Text>
      ) : null}

      {submitting ? (
        <View className="py-4">
          <Loading testID={`${context}-apple-loading`} />
        </View>
      ) : (
        <AppleAuthentication.AppleAuthenticationButton
          testID={`${context}-apple-submit`}
          buttonType={
            context === 'signup'
              ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
              : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
          }
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={APPLE_BUTTON_HEIGHT / 2}
          style={{ width: '100%', height: APPLE_BUTTON_HEIGHT }}
          onPress={() => void handlePress()}
        />
      )}
    </View>
  );
}
