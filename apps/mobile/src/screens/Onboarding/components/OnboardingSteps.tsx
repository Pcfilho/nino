import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

import { Button, NinoGuide, NINO_GUIDE_STAGE_MASCOT_SIZE, Text } from '@/components/ui';
import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { trackWithSession } from '@/lib/analytics';

interface StepProps {
  onNext: () => void;
}

export const SAGE_BOX = 240;
export const MINT_BOX = 224;
export const SAGE_VISIBLE_LEFT_PCT = 0.0641;
export const MINT_VISIBLE_RIGHT_PCT = 0.905;
export const EDGE_BLEED_MARGIN = 24;

export const BLOB_DRIFT_MAX_X = 6;
const SAGE_DRIFT = { x: 5, y: -4, legMs: 5600 };
const MINT_DRIFT = { x: -BLOB_DRIFT_MAX_X, y: 5, legMs: 6800 };

function AmbientBlobs({ mascotBox }: { mascotBox: number }) {
  const { width: screenWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const sageDrift = useSharedValue(0);
  const mintDrift = useSharedValue(0);
  const halfGap = (screenWidth - mascotBox) / 2;
  const sageLeft = -(halfGap + SAGE_VISIBLE_LEFT_PCT * SAGE_BOX + EDGE_BLEED_MARGIN);
  const mintRight = -(halfGap + (1 - MINT_VISIBLE_RIGHT_PCT) * MINT_BOX + EDGE_BLEED_MARGIN);

  useEffect(() => {
    if (reduceMotion) {
      sageDrift.value = 0;
      mintDrift.value = 0;
      return;
    }
    const cycle = (legMs: number) =>
      withRepeat(
        withSequence(
          withTiming(1, { duration: legMs, easing: Easing.inOut(Easing.sin) }),
          withTiming(-1, { duration: legMs, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    sageDrift.value = cycle(SAGE_DRIFT.legMs);
    mintDrift.value = cycle(MINT_DRIFT.legMs);
  }, [mintDrift, reduceMotion, sageDrift]);

  const sageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: SAGE_DRIFT.x * sageDrift.value },
      { translateY: SAGE_DRIFT.y * sageDrift.value },
    ],
  }));
  const mintStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: MINT_DRIFT.x * mintDrift.value },
      { translateY: MINT_DRIFT.y * mintDrift.value },
    ],
  }));

  return (
    <View
      pointerEvents="none"
      className="absolute items-center justify-center"
      style={{
        top: 0,
        left: '50%',
        marginLeft: -mascotBox / 2,
        width: mascotBox,
        height: mascotBox,
      }}
    >
      <Animated.View
        testID="onboarding-blob-c-drift"
        pointerEvents="none"
        style={[{ position: 'absolute', inset: 0 }, sageStyle]}
      >
        <Svg
          testID="onboarding-blob-c"
          width={SAGE_BOX}
          height={SAGE_BOX}
          viewBox="0 0 100 100"
          style={{ position: 'absolute', opacity: 0.28, top: -25, left: sageLeft }}
        >
          <Path d={BLOB_PATHS.c} fill={colors.sage} />
        </Svg>
      </Animated.View>
      <Animated.View
        testID="onboarding-blob-d-drift"
        pointerEvents="none"
        style={[{ position: 'absolute', inset: 0 }, mintStyle]}
      >
        <Svg
          testID="onboarding-blob-d"
          width={MINT_BOX}
          height={MINT_BOX}
          viewBox="0 0 100 100"
          style={{ position: 'absolute', opacity: 0.22, bottom: -17, right: mintRight }}
        >
          <Path d={BLOB_PATHS.d} fill={colors.mint} />
        </Svg>
      </Animated.View>
    </View>
  );
}

export const CTA_ENTER_DELAY_MS = 380;
export const CTA_ENTER_MS = 320;
const CTA_RISE = 14;

const GLOW_MIN = 0.55;
const GLOW_MAX = 1;
const GLOW_REST = 0.75;
const GLOW_LEG_MS = 3200;
const CTA_HEIGHT = 48;
const GLOW_HEIGHT = 124;

function CtaGlow({ progress }: { progress: SharedValue<number> }) {
  const { width } = useWindowDimensions();
  const style = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Animated.View
      testID="onboarding-cta-glow"
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: CTA_HEIGHT - GLOW_HEIGHT,
          left: '50%',
          marginLeft: -width / 2,
          width,
          height: GLOW_HEIGHT,
        },
        style,
      ]}
    >
      <Svg width={width} height={GLOW_HEIGHT}>
        <Defs>
          <RadialGradient id="onboarding-cta-glow-fill" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={colors['peach-highlight']} stopOpacity={0.5} />
            <Stop offset="55%" stopColor={colors['peach-highlight']} stopOpacity={0.22} />
            <Stop offset="100%" stopColor={colors['peach-highlight']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={width / 2}
          cy={GLOW_HEIGHT / 2}
          rx={width * 0.42}
          ry={GLOW_HEIGHT / 2}
          fill="url(#onboarding-cta-glow-fill)"
        />
      </Svg>
    </Animated.View>
  );
}

const TOP_SPACER_FLEX = 1;
const MIDDLE_SPACER_FLEX = 1.35;

export function NinoIntroStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const [leaving, setLeaving] = useState(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctaOpacity = useSharedValue(0);
  const ctaY = useSharedValue(reduceMotion ? 0 : CTA_RISE);
  const glow = useSharedValue(0);

  useEffect(
    () => () => {
      if (exitTimer.current) {
        clearTimeout(exitTimer.current);
      }
    },
    []
  );

  useEffect(() => {
    ctaOpacity.value = withDelay(CTA_ENTER_DELAY_MS, withTiming(1, { duration: CTA_ENTER_MS }));
    if (reduceMotion) {
      ctaY.value = 0;
      glow.value = GLOW_REST;
      return;
    }
    ctaY.value = withDelay(
      CTA_ENTER_DELAY_MS,
      withTiming(0, { duration: CTA_ENTER_MS, easing: Easing.out(Easing.cubic) })
    );
    glow.value = withDelay(
      CTA_ENTER_DELAY_MS + CTA_ENTER_MS,
      withRepeat(
        withSequence(
          withTiming(GLOW_MAX, { duration: GLOW_LEG_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(GLOW_MIN, { duration: GLOW_LEG_MS, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
  }, [ctaOpacity, ctaY, glow, reduceMotion]);

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: ctaOpacity.value,
    transform: [{ translateY: ctaY.value }],
  }));

  function continueToProof() {
    setLeaving(true);
    trackWithSession('onboarding_nino_morph_completed');
    exitTimer.current = setTimeout(onNext, 220);
  }

  return (
    <View className="flex-1 items-center">
      <View style={{ flex: TOP_SPACER_FLEX }} />
      <View className="w-full items-center">
        <AmbientBlobs mascotBox={NINO_GUIDE_STAGE_MASCOT_SIZE} />
        <NinoGuide
          testID="onboarding-nino-guide"
          variant="stage"
          expression="happy"
          message={t('onboarding.nino.speech')}
          morph={leaving}
        />
      </View>
      <View style={{ flex: MIDDLE_SPACER_FLEX }} />
      <Animated.View className="w-full items-center" style={ctaStyle}>
        <View className="w-full">
          <CtaGlow progress={glow} />
          <Button
            testID="onboarding-nino-cta"
            variant="primary-gradient"
            title={t('onboarding.nino.cta')}
            loading={leaving}
            onPress={continueToProof}
          />
        </View>
        <Text className="mt-3 text-center text-xs text-ink-soft">{t('onboarding.nino.note')}</Text>
      </Animated.View>
    </View>
  );
}
