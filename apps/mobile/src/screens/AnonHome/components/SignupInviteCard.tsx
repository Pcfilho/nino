import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';

export interface SignupInviteCardProps {
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * O convite de conta (spec-06 §9.6) — **convite, não portão**.
 *
 * Duas leis vivem nesta caixa:
 * - **#340 / §11.5:** o que a conta vende é CONTINUIDADE (carteira de vacina, lembrete de dose,
 *   Dr. Pet). Nunca a custódia do arquivo: compartilhar e salvar já funcionam sem conta, logo
 *   sugerir que o cartoon depende dela seria mentira e chantagem ao mesmo tempo. É por isso que o
 *   corpo termina devolvendo o cartoon ao tutor, e a cerca dessa frase é `i18n.test.ts`.
 * - **ADR 0007 regra 1:** a recusa é neutra, sem lista do que a pessoa "perde". Recusar dispensa o
 *   cartão, e a tela ainda deixa um link discreto: nem insistência, nem porta fechada.
 */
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
