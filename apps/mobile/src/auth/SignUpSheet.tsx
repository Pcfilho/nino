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

export function SignUpSheet({ onSuccess }: SignUpSheetProps) {
  const { t } = useTranslation();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

              {Platform.OS === 'ios' ? (
                <AppleSignInButton context="signup" onSuccess={onSuccess} />
              ) : null}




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
