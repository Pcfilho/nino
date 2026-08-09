import { Image } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import {
  Button,
  Card,
  NinoGuide,
  NINO_GUIDE_STAGE_MASCOT_SIZE,
  SFSymbol,
  Text,
  type SFSymbolName,
} from '@/components/ui';
import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';

interface ProofStepProps {
  onNext: () => void;
}

export interface ProofPair {
  id: string;
  before: number;
  after: number;
}

export const PROOF_PAIRS: readonly ProofPair[] = [];

const ENTER_MS = 320;
const ENTER_RISE = 12;

function useEntrance() {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, { duration: ENTER_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * ENTER_RISE }],
  }));
}


function ProofFrame({ label, source }: { label: string; source: number }) {
  return (
    <View className="flex-1">
      <View className="aspect-square w-full overflow-hidden rounded-card border border-border bg-card">
        <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      </View>
      <Text role="caption" className="mt-2 text-center">
        {label}
      </Text>
    </View>
  );
}

export function ProofGallery({ pairs }: { pairs: readonly ProofPair[] }) {
  const { t } = useTranslation();

  return (
    <View className="flex-1 justify-center" testID="onboarding-proof-gallery">
      <Text role="title" className="text-center">
        {t('onboarding.proof.title')}
      </Text>
      <Text role="body" className="mt-2 text-center text-ink-soft">
        {t('onboarding.proof.body')}
      </Text>
      <View className="mt-5 gap-5">
        {pairs.map((pair, index) => (
          <View
            key={pair.id}
            className="flex-row items-center gap-3"
            testID={`onboarding-proof-pair-${index}`}
          >
            <ProofFrame label={t('onboarding.proof.before')} source={pair.before} />
            <SFSymbol
              name="arrow.right"
              size={18}
              color={colors['ink-soft']}
              fallback={<Text className="text-base text-ink-soft">→</Text>}
            />
            <ProofFrame label={t('onboarding.proof.after')} source={pair.after} />
          </View>
        ))}
      </View>
    </View>
  );
}


export const PROOF_BLOB_TOP = 30;
export const MASCOT_INK_TOP_RATIO = 0.12;
export const BLOB_A_TOP_RATIO = 0.04;
export const BLOB_A_BOTTOM_RATIO = 0.85;
export const PROOF_BLOB_SIZE = Math.floor(
  (NINO_GUIDE_STAGE_MASCOT_SIZE - PROOF_BLOB_TOP) / BLOB_A_BOTTOM_RATIO
);

function ProofStyleStage({ message }: { message: string }) {
  return (
    <View className="w-full items-center">
      <View
        testID="onboarding-proof-blob"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          top: PROOF_BLOB_TOP,
          left: '50%',
          marginLeft: -PROOF_BLOB_SIZE / 2,
        }}
      >
        <Svg
          width={PROOF_BLOB_SIZE}
          height={PROOF_BLOB_SIZE}
          viewBox="0 0 100 100"
          style={{ opacity: 0.32 }}
        >
          <Path d={BLOB_PATHS.a} fill={colors['brand-peach']} />
        </Svg>
      </View>
      <NinoGuide
        testID="onboarding-proof-guide"
        variant="stage"
        expression="desenhando"
        message={message}
      />
    </View>
  );
}

export const TOP_SPACER_FLEX = 1.1;
export const STAGE_SPACER_FLEX = 1;
export const STEPS_SPACER_FLEX = 1;

function StyleProof() {
  const { t } = useTranslation();
  const steps: readonly { icon: SFSymbolName; label: string }[] = [
    { icon: 'photo.on.rectangle', label: t('onboarding.proof.style.step1') },
    { icon: 'paintbrush.pointed.fill', label: t('onboarding.proof.style.step2') },
    { icon: 'square.and.arrow.up', label: t('onboarding.proof.style.step3') },
  ];

  return (
    <View className="flex-1 items-center" testID="onboarding-proof-style">
      <View style={{ flex: TOP_SPACER_FLEX }} />
      <ProofStyleStage message={t('onboarding.proof.style.speech')} />
      <View style={{ flex: STAGE_SPACER_FLEX }} />

      <Card className="w-full gap-3">
        {steps.map(({ icon, label }) => (
          <View key={icon} className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
              <SFSymbol name={icon} size={17} color={colors['ink-soft']} />
            </View>
            <Text role="body" className="flex-1">
              {label}
            </Text>
          </View>
        ))}
      </Card>
      <View style={{ flex: STEPS_SPACER_FLEX }} />
      <Text role="caption" className="text-center" testID="onboarding-proof-style-note">
        {t('onboarding.proof.style.note')}
      </Text>
    </View>
  );
}

export function ProofStep({ onNext }: ProofStepProps) {
  const { t } = useTranslation();
  const entrance = useEntrance();

  return (
    <Animated.View className="flex-1 gap-5" style={entrance} testID="onboarding-proof-step">
      {PROOF_PAIRS.length > 0 ? <ProofGallery pairs={PROOF_PAIRS} /> : <StyleProof />}
      <Button
        testID="onboarding-proof-cta"
        variant="primary-gradient"
        title={t('onboarding.proof.cta')}
        onPress={onNext}
      />
    </Animated.View>
  );
}
