import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Switch, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Card, ListItem, Screen, SectionHeader, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { track, trackWithSession } from '@/lib/analytics';
import { useSettingsStore } from '@/stores/useSettingsStore';

export function PetVoiceSettingsScreen() {
  const { t } = useTranslation();
  const enabled = useSettingsStore((state) => state.petVoiceEnabled);
  const setEnabled = useSettingsStore((state) => state.setPetVoiceEnabled);
  const auth = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const change = (value: boolean) => {
    setEnabled(value);
    track('pet_voice_setting_changed', { enabled: value });
  };

  const confirmSignOut = () => {
    trackWithSession('sign_out_tapped', { source: 'settings' });
    Alert.alert(
      t('settings.account.signOut.confirmTitle'),
      t('settings.account.signOut.confirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.account.signOut.confirmCta'),
          style: 'destructive',
          onPress: () => {
            setSigningOut(true);
            void auth
              .signOut()
              .then(() => trackWithSession('sign_out_confirmed', { source: 'settings' }))
              .finally(() => setSigningOut(false));
          },
        },
      ]
    );
  };

  return (
    <Screen testID="pet-voice-settings-screen">
      <Text className="text-muted-foreground">{t('settings.subtitle')}</Text>

      <Card className="gap-3" testID="pet-voice-setting-card">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 gap-2">
            <Text role="heading">{t('settings.petVoice.title')}</Text>
            <Text className="text-muted-foreground">{t('settings.petVoice.description')}</Text>
          </View>
          <Switch
            accessibilityLabel={t('settings.petVoice.title')}
            testID="settings-pet-voice-toggle"
            value={enabled}
            onValueChange={change}
            trackColor={{ false: colors.muted, true: colors.mint }}
            thumbColor={colors.card}
          />
        </View>
        <Text className="text-sm text-muted-foreground">
          {t(
            enabled
              ? 'settings.petVoice.preview.firstPerson'
              : 'settings.petVoice.preview.thirdPerson'
          )}
        </Text>
      </Card>

      <SectionHeader title={t('settings.account.title')} testID="settings-account-header" />
      <Card className="p-0 py-1" testID="account-settings-card">
        <ListItem
          testID="settings-sign-out"
          icon="rectangle.portrait.and.arrow.right"
          destructive
          title={t('settings.account.signOut.cta')}
          chevron={false}
          onPress={() => {
            if (signingOut) return;
            confirmSignOut();
          }}
        />
      </Card>
    </Screen>
  );
}
