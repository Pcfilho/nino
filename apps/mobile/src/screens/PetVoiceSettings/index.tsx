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

  // Sair só encerra a sessão Clerk. Nunca navega e nunca toca o cartoon salvo no device
  // (`localCartoon.ts`, #339): ele é do tutor, não da conta. Para onde o app vai depois é decisão
  // de `useSessionGate` (`(tabs)/_layout.tsx`), que reage sozinho a `user` virando `null` — escrever
  // um `router.replace` aqui duplicaria essa decisão num segundo lugar, exatamente o que a #486 já
  // consertou para o guard de sessão.
  //
  // #502: ESTE `Alert` FICA, e é o único do app. `padroes-de-tela.md` §8.3 manda erro e aviso para
  // o `Banner`, mas isto não é aviso: é confirmação DESTRUTIVA de uma ação irreversível na sessão,
  // e confirmação precisa de foco modal e de um botão de cancelar que o sistema desenha. Um banner
  // inline seria dispensável por rolagem, que é exatamente o que uma confirmação não pode ser.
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
    // #373: header é do `_layout` (regra derivada 3, docs/design/navegacao.md §2.1).
    // #502: `SafeAreaView` + `ScrollView` à mão viraram `Screen` (`padroes-de-tela.md` §3).
    <Screen testID="pet-voice-settings-screen">
      <Text className="text-muted-foreground">{t('settings.subtitle')}</Text>

      <Card className="gap-3" testID="pet-voice-setting-card">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 gap-2">
            <Text role="heading">{t('settings.petVoice.title')}</Text>
            <Text className="text-muted-foreground">{t('settings.petVoice.description')}</Text>
          </View>
          {/* O interruptor não vira `ListItem`: a linha inteira NÃO é o alvo aqui (tocar no texto
              não pode inverter uma preferência), e é o `Switch` que carrega o estado. */}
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

      {/* O título "Conta" era um `<Text className="text-lg font-semibold">` — uma das cinco
          grafias de "isto é um título" que o §1 de `padroes-de-tela.md` mediu. Agora é o papel. */}
      <SectionHeader title={t('settings.account.title')} testID="settings-account-header" />
      <Card className="p-0 py-1" testID="account-settings-card">
        <ListItem
          testID="settings-sign-out"
          icon="rectangle.portrait.and.arrow.right"
          destructive
          title={t('settings.account.signOut.cta')}
          // Sem chevron: a linha não LEVA a lugar nenhum, ela abre a confirmação do sistema. O
          // chevron prometeria uma tela adiante que não existe.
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
