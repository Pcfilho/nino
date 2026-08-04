import { useSignInWithApple } from '@clerk/expo/apple';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Loading, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

// Casa com o `py-4` dos botões de e-mail dos dois sheets, e o `cornerRadius` metade disto é o que
// dá o `rounded-full` que o resto do sheet usa.
const APPLE_BUTTON_HEIGHT = 56;

interface AppleSignInButtonProps {
  // Só existe um `t()` por família (`auth.signin.*` / `auth.signup.*`) e os eventos de
  // analytics espelham a mesma família — daí o componente ser compartilhado com um único
  // parâmetro de contexto, em vez de duas cópias quase-idênticas.
  context: 'signin' | 'signup';
  onSuccess: () => void;
}

// #534 (2ª fatia): entrada nativa com a Apple, ao lado do e-mail+código — nunca substituindo,
// já que o Clerk trata sozinho a troca de ID token e o transfer entre sign-in/sign-up.
//
// SILÊNCIO NO CANCELAMENTO NÃO É `catch`: medi o `useSignInWithApple.ios.js` instalado
// (node_modules/@clerk/expo/dist/hooks/useSignInWithApple.ios.js) e `ERR_REQUEST_CANCELED` é
// engolido DENTRO do hook — ele nunca escapa como exceção, a Promise resolve normalmente com
// `createdSessionId: null`. Por isso o silêncio mora no ramo de resolução (`!createdSessionId`),
// não no `catch`. O `catch` continua tratando esse código de propósito, como segunda linha de
// defesa caso uma versão futura do hook mude esse contrato.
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
        // Sem sessão e sem exceção: o tutor desistiu do prompt nativo, ou o Clerk ainda não
        // carregou. Nenhum dos dois é falha do produto — ficar quieto é o comportamento certo.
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
        // `py-4` no invólucro, e não no `Loading`: a espera ocupa a MESMA altura do botão nativo que
        // ela substitui, senão o sheet encolhe embaixo do dedo no instante do toque.
        <View className="py-4">
          <Loading testID={`${context}-apple-loading`} />
        </View>
      ) : (
        // ESTE BOTÃO É NATIVO E NÃO PODE VIRAR `Pressable` COM `className` — é a exceção da regra 1,
        // e a razão não é estética: a Apple só aceita botão próprio se ele trouxer o logo oficial, o
        // título aprovado, as cores e as proporções dela (HIG "Sign in with Apple"). O botão de
        // texto que existia aqui antes não tinha o logo, e o app já carrega risco de reprovação
        // (#362). O componente do sistema é aprovado, localizado e acessível de fábrica.
        //
        // `width`/`height` em número são OBRIGATÓRIOS (sem eles o botão não aparece) e
        // `backgroundColor`/`borderRadius` no `style` são PROIBIDOS — a cor sai de `buttonStyle` e o
        // raio de `cornerRadius`, que é o que deixa ele redondo como os irmãos do sheet.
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
