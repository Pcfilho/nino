import { useSignIn } from '@clerk/expo';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView } from 'react-native';

import { Banner, Button, SheetScreen, Text, TextFieldInput } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

import { AppleSignInButton } from './AppleSignInButton';

interface SignInSheetProps {
  onSuccess: () => void;
}

type Step = 'form' | 'verify';

export function SignInSheet({ onSuccess }: SignInSheetProps) {
  const { t } = useTranslation();
  const { signIn } = useSignIn();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function fail(step: string, detail?: string) {
    setError(t('auth.signin.error'));
    trackWithSession('signin_failed', { step, detail: detail ?? null });
  }

  function reset() {
    setStep('form');
    setEmail('');
    setCode('');
    setError(null);
    setSubmitting(false);
  }

  async function finalize() {
    if (signIn.status !== 'complete') {
      fail('incomplete');
      return;
    }
    try {
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        fail('finalize', finalizeError.message);
        return;
      }
      trackWithSession('signin_completed');
      reset();
      onSuccess();
    } catch (thrown) {
      fail('threw', thrown instanceof Error ? thrown.message : String(thrown));
    }
  }

  async function submitForm() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: sendError } = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
      if (sendError) {
        fail('send-code', sendError.message);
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
      const { error: verifyError } = await signIn.emailCode.verifyCode({ code });
      if (verifyError) {
        fail('verify', verifyError.message);
        return;
      }
      await finalize();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      testID="signin-sheet"
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {step === 'form' ? (
        <SheetScreen
          footer={
            <>
              <Button
                testID="signin-submit"
                title={t('auth.signin.submit')}
                disabled={!email.trim()}
                loading={submitting}
                onPress={() => void submitForm()}
              />

              {Platform.OS === 'ios' ? (
                <AppleSignInButton context="signin" onSuccess={onSuccess} />
              ) : null}
            </>
          }
        >
          <Text role="heading">{t('auth.signin.title')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signin.subtitle')}</Text>

          <TextFieldInput
            testID="signin-email-input"
            accessibilityLabel={t('auth.signin.emailLabel')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.signin.emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          {error ? <Banner testID="signin-error" tone="error" message={error} /> : null}
        </SheetScreen>
      ) : (
        <SheetScreen
          footer={
            <Button
              testID="signin-verify-submit"
              title={t('auth.signin.verifySubmit')}
              disabled={!code.trim()}
              loading={submitting}
              onPress={() => void submitCode()}
            />
          }
        >
          <Text role="heading">{t('auth.signin.verifyTitle')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signin.verifyHint', { email })}</Text>

          <TextFieldInput
            testID="signin-code-input"
            accessibilityLabel={t('auth.signin.codeLabel')}
            value={code}
            onChangeText={setCode}
            placeholder={t('auth.signin.codePlaceholder')}
            keyboardType="number-pad"
          />

          {error ? <Banner testID="signin-verify-error" tone="error" message={error} /> : null}
        </SheetScreen>
      )}
    </ScrollView>
  );
}
