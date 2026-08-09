import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import type { Consent } from '@nino/shared';

import { Button, SFSymbol, SheetScreen, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { CONSENT_POLICY_URL, CONSENT_POLICY_VERSION } from '@/lib/consent';
import { useConsentStore } from '@/stores/useConsentStore';
import { type ConsentSheetSource, useSheetReturnStore } from '@/stores/useSheetReturnStore';

const sources: readonly ConsentSheetSource[] = ['capture', 'onboarding'];

export function ConsentScreen() {
  const { t } = useTranslation();
  const { source: rawSource } = useLocalSearchParams<{ source?: string }>();
  const source: ConsentSheetSource = sources.includes(rawSource as ConsentSheetSource)
    ? (rawSource as ConsentSheetSource)
    : 'capture';
  const setConsent = useConsentStore((state) => state.setConsent);
  const resolveConsent = useSheetReturnStore((state) => state.resolveConsent);
  const [checked, setChecked] = useState(false);

  const acceptingRef = useRef(false);

  const handled = useRef(false);

  useEffect(
    () => () => {
      if (handled.current) return;
      handled.current = true;
      trackWithSession('consent_declined', { policy_version: CONSENT_POLICY_VERSION });
      resolveConsent({ source, accepted: false });
    },
    [resolveConsent, source],
  );

  const shownRef = useRef(false);
  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackWithSession('consent_viewed');
  }, []);

  const handleAccept = useCallback(() => {
    if (!checked || acceptingRef.current) return;
    acceptingRef.current = true;
    handled.current = true;
    const consent: Consent = {
      acceptedAt: new Date().toISOString(),
      policyVersion: CONSENT_POLICY_VERSION,
    };
    trackWithSession('consent_accepted', { policy_version: CONSENT_POLICY_VERSION });
    setConsent(consent);
    resolveConsent({ source, accepted: true });
    router.back();
  }, [checked, resolveConsent, setConsent, source]);

  const handleDecline = useCallback(() => {
    handled.current = true;
    trackWithSession('consent_declined', { policy_version: CONSENT_POLICY_VERSION });
    resolveConsent({ source, accepted: false });
    router.back();
  }, [resolveConsent, source]);

  return (
    <SheetScreen
      testID="consent-sheet"
      footer={
        <>
          <Button
            testID="consent-continue"
            title={t('consent.continue')}
            disabled={!checked}
            onPress={handleAccept}
          />
          <Button
            testID="consent-not-now"
            variant="ghost"
            title={t('consent.notNow')}
            onPress={handleDecline}
          />
        </>
      }
    >
      <Text role="heading">{t('consent.title')}</Text>
      <Text className="text-sm text-ink-soft">{t('consent.body')}</Text>
      <Text className="text-sm text-ink-soft">{t('consent.retention')}</Text>

      <Pressable
        accessibilityRole="link"
        testID="consent-policy-link"
        onPress={() => {
          void Linking.openURL(CONSENT_POLICY_URL).catch(() => undefined);
        }}
      >
        <Text className="text-sm font-semibold text-primary underline">
          {t('consent.policyLink')}
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        testID="consent-checkbox"
        onPress={() => setChecked((prev) => !prev)}
        className="flex-row items-center gap-3 pt-1"
      >
        <View
          className={cn(
            'h-6 w-6 items-center justify-center rounded border-2 border-border',
            checked ? 'bg-primary' : 'bg-background',
          )}
        >
          {checked ? (
            <SFSymbol
              name="checkmark"
              size={14}
              color={colors['primary-foreground']}
              fallback={<Text className="text-xs font-bold text-primary-foreground">✓</Text>}
            />
          ) : null}
        </View>
        <Text className="flex-1 text-sm">{t('consent.checkboxLabel')}</Text>
      </Pressable>
    </SheetScreen>
  );
}
