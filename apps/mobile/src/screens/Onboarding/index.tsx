import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { Screen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { useConsentStore } from '@/stores/useConsentStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { NinoIntroStep } from './components/OnboardingSteps';
import { ProofStep } from './components/ProofStep';
import { WelcomeStage } from './components/WelcomeStage';

const STEPS = ['nino', 'proof'] as const;
type Step = (typeof STEPS)[number];

export function OnboardingScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const step: Step = STEPS[index];
  const consent = useConsentStore((state) => state.consent);
  const consentResolution = useSheetReturnStore((state) => state.consentResolution);
  const consumeConsentResolution = useSheetReturnStore((state) => state.consumeConsentResolution);

  useEffect(() => {
    trackWithSession('onboarding_step_viewed', { step });
  }, [step]);

  const goToCapture = useCallback(() => {
    trackWithSession('onboarding_completed');
    router.replace('/capture');
  }, [router]);

  const goNext = useCallback(() => {
    if (index < STEPS.length - 1) {
      setIndex(index + 1);
      return;
    }
    if (consent) {
      goToCapture();
      return;
    }
    router.push({ pathname: '/consent', params: { source: 'onboarding' } });
  }, [consent, goToCapture, index, router]);

  useEffect(() => {
    if (!consentResolution || consentResolution.source !== 'onboarding') return;
    consumeConsentResolution();
    if (consentResolution.accepted) goToCapture();
  }, [consentResolution, consumeConsentResolution, goToCapture]);

  return (
    <View className="flex-1 bg-background" testID="onboarding-screen">
      {step === 'nino' ? (
        <>
          <WelcomeStage />
          <SafeAreaView className="flex-1" edges={['top', 'left', 'right', 'bottom']}>
            <View className="flex-1 px-6 pb-6">
              <NinoIntroStep onNext={goNext} />
            </View>
          </SafeAreaView>
        </>
      ) : (
        <Screen variant="stage">
          <ProofStep onNext={goNext} />
        </Screen>
      )}
    </View>
  );
}
