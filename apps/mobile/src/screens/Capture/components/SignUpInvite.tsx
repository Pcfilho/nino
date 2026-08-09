import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';

interface SignUpInviteProps {
  name: string;
  onSignUp: () => void;
  onDecline: () => void;
}

export function SignUpInvite({ name, onSignUp, onDecline }: SignUpInviteProps) {
  const { t } = useTranslation();

  return (
    <View className="mt-5 w-full gap-3" testID="signup-invite">
      <Text role="heading" className="text-center" testID="signup-invite-title">
        {t('auth.signup.anchored.title', { name })}
      </Text>
      <Text className="text-center text-sm text-ink-soft" testID="signup-invite-body">
        {t('auth.signup.anchored.body', { name })}
      </Text>

      <Pressable
        accessibilityRole="button"
        testID="signup-cta"
        onPress={onSignUp}
        className="h-14 w-full items-center justify-center rounded-full bg-accent px-6"
      >
        <Text className="font-bold text-accent-foreground">
          {t('auth.signup.anchored.cta', { name })}
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        testID="signup-decline"
        onPress={onDecline}
        className="items-center px-6 py-3"
      >
        <Text className="text-sm font-semibold text-ink-soft">{t('common.notNow')}</Text>
      </Pressable>
    </View>
  );
}
