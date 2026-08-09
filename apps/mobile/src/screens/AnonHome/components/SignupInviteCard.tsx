import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

export interface SignupInviteCardProps {
  onAccept: () => void;
  onDecline: () => void;
}

export function SignupInviteCard({ onAccept, onDecline }: SignupInviteCardProps) {
  const { t } = useTranslation();

  return (
    <Card className="mt-3 gap-3" testID="anon-home-signup-invite">
      <View className="gap-2">
        <Text role="heading">{t('anonHome.signup.title')}</Text>
        <Text className="text-sm text-ink-soft">{t('anonHome.signup.body')}</Text>
      </View>
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Button
            testID="anon-home-signup-accept"
            title={t('anonHome.signup.accept')}
            onPress={onAccept}
          />
        </View>
        <Button
          testID="anon-home-signup-decline"
          variant="ghost"
          title={t('anonHome.signup.decline')}
          onPress={onDecline}
        />
      </View>
    </Card>
  );
}
