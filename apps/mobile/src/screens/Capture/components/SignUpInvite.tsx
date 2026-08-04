import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';

interface SignUpInviteProps {
  /** Nome já resolvido pelo chamador (nome digitado ou `common.petFallbackName`). */
  name: string;
  onSignUp: () => void;
  onDecline: () => void;
}

/**
 * O pedido de conta, ancorado no nome do pet (spec-06 §9.1 linha 9, §9.5, #341).
 *
 * Duas leis mandam nesta tela:
 *
 * 1. **A âncora.** "Criar conta" é sobre nós; "quer que eu guarde o Bidu aqui com você?" é
 *    sobre ele. É por isso que o nome vem ANTES do signup e não depois: ele transforma
 *    burocracia em consequência. Sem nome a copy degrada em `common.petFallbackName` e o
 *    pedido continua funcionando — o campo nunca foi gate.
 * 2. **A saída visível.** A pesquisa que fundamenta o §9.5 mediu +131% de ativação ao tornar
 *    a porta de saída visível. "Agora não" é um botão de verdade, no fluxo, sem penalidade:
 *    recusar devolve o usuário ao reveal com compartilhar/salvar intactos.
 *
 * E uma que ela NÃO pode quebrar: o signup vende **continuidade** (o Nino que lembra do pet,
 * carteira de vacina, Dr. Pet), **nunca a custódia do arquivo** (§9.4 / §11.5). Compartilhar e
 * salvar já são livres sem conta (#340), e a copy diz isso em voz alta em vez de deixar no ar.
 */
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

      {/* Pílula `accent` montada à mão, e a exceção é declarada: o `Button` do DS não tem
          variante `accent` (primary · primary-gradient · confirm · secondary · ghost), e o pêssego
          aqui não é gosto — é o que impede DUAS pílulas laranja na mesma tela, já que o
          `reveal-plan-cta` logo acima é a única `primary` do reveal (spec-01 §4). Criar a variante
          é decisão de design system, não de tela. */}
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
