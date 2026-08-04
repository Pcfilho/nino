import { useSignUp } from '@clerk/expo';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView } from 'react-native';

import { Banner, Button, SheetScreen, Text, TextFieldInput } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

import { AppleSignInButton } from './AppleSignInButton';

interface SignUpSheetProps {
  onSuccess: () => void;
}

type Step = 'form' | 'verify';

// Signup pós-reveal (#149, ADR 0002 aha-first) — conteúdo da rota formSheet contextual sobre o
// reveal do avatar, nunca antes da foto/geração. Fechar a rota mantém a sessão anônima
// funcionando normalmente — signup não é bloqueante. Fluxo e-mail + código via Signal API do
// Clerk Core 3 (`useSignUp` / `signUp.create()` / `signUp.verifications` / `signUp.finalize()`).
// SEM SENHA (decisão do dono do produto): o cadastro já mandava código por e-mail antes de ainda
// pedir senha — a senha era metade sobrando, não metade que faltava. Magic link foi considerado e
// recusado: em celular ele tira o tutor do app, depende de universal link e quebra quando o
// e-mail abre noutro aparelho.
export function SignUpSheet({ onSuccess }: SignUpSheetProps) {
  const { t } = useTranslation();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // #478: a mensagem do Clerk NUNCA vai pra tela. `ClerkError.message` é texto de
  // DESENVOLVEDOR (a tipagem instalada diz "should not be shown to the user") e o construtor o
  // formata como `Clerk: <msg>\n\n(code="...")\n\nDocs: <url>` — o tutor via o nome do
  // fornecedor, um código interno e uma URL de docs. E ele DISTINGUE "e-mail já em uso" de outros
  // erros, que é enumeração de usuários numa tela pública.
  //
  // Isto é conserto de defeito PRÉ-EXISTENTE, e entra aqui por um motivo: o #478 espelhou este
  // arquivo para criar o `SignInSheet`, então consertar só o novo deixaria o mesmo vazamento vinte
  // linhas acima, no fluxo irmão. A mensagem crua não se perde — vai pro analytics, que é onde
  // diagnóstico mora (mesma doutrina de `lib/generationErrors.ts`).
  function fail(step: string, detail?: string) {
    setError(t('auth.signup.error'));
    trackWithSession('signup_failed', { step, detail: detail ?? null });
  }

  function reset() {
    setStep('form');
    setEmail('');
    setCode('');
    setError(null);
    setSubmitting(false);
  }

  async function finalizeIfComplete() {
    if (signUp.status !== 'complete') return;
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) {
      fail('finalize', finalizeError.message);
      return;
    }
    trackWithSession('signup_completed');
    reset();
    onSuccess();
  }

  async function submitForm() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: createError } = await signUp.create({ emailAddress: email.trim() });
      if (createError) {
        fail('form', createError.message);
        return;
      }
      if (signUp.status === 'complete') {
        await finalizeIfComplete();
        return;
      }
      const { error: codeError } = await signUp.verifications.sendEmailCode();
      if (codeError) {
        fail('send-code', codeError.message);
        return;
      }
      setStep('verify');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitCode() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code });
      if (verifyError) {
        fail('verify', verifyError.message);
        return;
      }
      await finalizeIfComplete();
    } finally {
      setSubmitting(false);
    }
  }

  // Casca igual à do `SignInSheet`, e pelas mesmas duas razões (ver o comentário lá): `SheetScreen`
  // traz o padding do §3.1 e o inset de baixo; o `ScrollView` com
  // `automaticallyAdjustKeyboardInsets` é o que mantém o CTA alcançável com o teclado aberto — a
  // detente `[0.75, 1]` do `_layout.tsx` sozinha não tira o botão de baixo do teclado.
  return (
    <ScrollView
      testID="signup-sheet"
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {step === 'form' ? (
        <SheetScreen
          footer={
            <>
              <Button
                testID="signup-submit"
                title={t('auth.signup.submit')}
                disabled={!email.trim()}
                loading={submitting}
                onPress={() => void submitForm()}
              />

              {/* O hook do Clerk é um módulo `.ios` — em Android/web ele nem existe do mesmo jeito
                  (stub que lança ao ser chamado), então a Apple é opção só nesta plataforma. */}
              {Platform.OS === 'ios' ? (
                <AppleSignInButton context="signup" onSuccess={onSuccess} />
              ) : null}

              {/* #478: a porta de ENTRADA mora aqui, e o lugar é o argumento. Toda superfície que
                  hoje pede conta abre este sheet (o reveal, pela #341; a casa anônima, pela #439),
                  então pendurar o "já tenho conta" nele faz as duas ganharem entrada sem inventar
                  superfície nova em tela nenhuma — e sem competir com o convite de cadastro, que é
                  o que converte o anônimo.

                  `replace` e não `push`: são duas respostas à MESMA pergunta ("e a sua conta?"), não
                  dois passos. Empilhar deixaria o cadastro atrás do login, e o "voltar" do tutor
                  que só errou de porta o devolveria ao formulário errado.

                  Só aparece no passo do formulário: no passo do código o tutor já tem cadastro em
                  curso, e oferecer login ali é oferecer que ele abandone o que já começou.

                  `ghost` e não um `Pressable` com texto laranja: era `text-primary` num sheet que
                  já tem um CTA laranja preenchido, o segundo-CTA-laranja que a N1 do §5 de
                  `padroes-de-tela.md` mandou matar — e o alvo de toque de `py-2` media 36pt, abaixo
                  dos 44 do HIG. A variante resolve os dois. */}
              <Button
                testID="signup-has-account"
                variant="ghost"
                title={t('auth.signin.hasAccount')}
                onPress={() => router.replace('/sign-in')}
              />
            </>
          }
        >
          <Text role="heading">{t('auth.signup.title')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signup.subtitle')}</Text>

          {/* `TextFieldInput` e não `TextField`: mesma razão do `SignInSheet` — o rótulo desta
              família é o `accessibilityLabel`, e altura extra aqui disputa espaço com o teclado. */}
          <TextFieldInput
            testID="signup-email-input"
            accessibilityLabel={t('auth.signup.emailLabel')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.signup.emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          {error ? <Banner testID="signup-error" tone="error" message={error} /> : null}
        </SheetScreen>
      ) : (
        <SheetScreen
          footer={
            <Button
              testID="signup-verify-submit"
              title={t('auth.signup.verifySubmit')}
              disabled={!code.trim()}
              loading={submitting}
              onPress={() => void submitCode()}
            />
          }
        >
          <Text role="heading">{t('auth.signup.verifyTitle')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signup.verifyHint', { email })}</Text>

          <TextFieldInput
            testID="signup-code-input"
            accessibilityLabel={t('auth.signup.codeLabel')}
            value={code}
            onChangeText={setCode}
            placeholder={t('auth.signup.codePlaceholder')}
            keyboardType="number-pad"
          />

          {error ? <Banner testID="signup-verify-error" tone="error" message={error} /> : null}
        </SheetScreen>
      )}
    </ScrollView>
  );
}
