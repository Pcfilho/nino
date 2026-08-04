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

// A entrada do funil v2 (spec-06 §9.1): welcome → prova, e nada mais antes do valor. Sem
// stepper/ProgressDots no caminho do hook (ADR 0002) — duas telas contínuas não precisam de
// régua, e régua anuncia burocracia justo onde o app promete facilidade.
const STEPS = ['nino', 'proof'] as const;
type Step = (typeof STEPS)[number];

export function OnboardingScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const step: Step = STEPS[index];
  // #338: consent (`/consent`, spec-06 §6) acontece aqui, antes da navegação pra captura, pra que
  // a permissão nativa (pedida só em /capture) nunca chegue antes do aceite.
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
    // Quem já aceitou nesta sessão não é perguntado de novo (o consent vive no store de sessão,
    // não neste componente): voltar ao funil depois de um erro não vira interrogatório.
    if (consent) {
      goToCapture();
      return;
    }
    router.push({ pathname: '/consent', params: { source: 'onboarding' } });
  }, [consent, goToCapture, index, router]);

  // Retorno da rota `/consent`: aceitar entrega a captura (única ação pendurada desta tela);
  // recusar só consome o marcador e fica na prova.
  useEffect(() => {
    if (!consentResolution || consentResolution.source !== 'onboarding') return;
    consumeConsentResolution();
    if (consentResolution.accepted) goToCapture();
  }, [consentResolution, consumeConsentResolution, goToCapture]);

  // Duas telas, dois palcos, e a diferença tem motivo.
  //
  // O welcome NÃO usa `Screen variant="stage"`: o shell pinta o gradiente DENTRO do próprio
  // componente, e o `WelcomeStage` precisa ficar atrás de uma SafeAreaView TRANSPARENTE (um
  // `bg-background` do shell cobriria o céu). Além disso o gradiente colhido é vertical de duas
  // paradas e o do welcome é diagonal de três, com platô frio medido para não apagar a hairline do
  // balão do Nino (`WelcomeStage.tsx`) — os dois convivem de propósito, ver o comentário do
  // `STAGE_GRADIENT_*` em `Screen.tsx`. O `WelcomeStage` fica irmão da SafeAreaView e não dentro
  // dela porque é a única posição em que ele é full-bleed: filho absoluto se posiciona pela caixa de
  // padding do pai, e ali o céu pararia na safe area e no `px-6`.
  //
  // A prova, essa sim, é o palco colhido: sem header nativo, quatro bordas, gradiente quente de tela
  // inteira — exatamente a linha "funil e palcos emocionais" do `padroes-de-tela.md` §3.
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
