import type { NinoPose } from '@nino/shared';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Animated, { Easing, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cn } from '@/lib/cn';


export interface NinoMascotProps {
  size?: number;
  className?: string;
  pose?: NinoPose;
  morph?: boolean;
  testID?: string;
  floatY?: boolean;
}

const FLOAT_LEG_MS = 2400;
const FLOAT_DISTANCE = 8;

const MASCOT_SOURCES: Record<NinoPose, ImageSource> = {
  resting: require('../../../assets/mascot/nino-resting.png') as ImageSource,
  happy: require('../../../assets/mascot/nino-happy.png') as ImageSource,
  celebrating: require('../../../assets/mascot/nino-celebrating.png') as ImageSource,
  duvida: require('../../../assets/mascot/nino-duvida.png') as ImageSource,
  desculpas: require('../../../assets/mascot/nino-desculpas.png') as ImageSource,
  guiando: require('../../../assets/mascot/nino-guiando.png') as ImageSource,
  pensando: require('../../../assets/mascot/nino-pensando.png') as ImageSource,
  desenhando: require('../../../assets/mascot/nino-desenhando.png') as ImageSource,
  pintando: require('../../../assets/mascot/nino-pintando.png') as ImageSource,
  concerned: require('../../../assets/mascot/nino-concerned.png') as ImageSource,
  sleeping: require('../../../assets/mascot/nino-sleeping.png') as ImageSource,
  'sleeping-zzz': require('../../../assets/mascot/nino-sleeping-zzz.png') as ImageSource,
};

export function NinoMascot({
  size = 120,
  className,
  pose = 'happy',
  morph = false,
  testID,
  floatY = false,
}: NinoMascotProps) {
  const { t } = useTranslation();
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    scale.value = withSpring(morph ? 0.84 : pose === 'celebrating' ? 1.08 : 1, {
      damping: 8,
      stiffness: 180,
    });
  }, [pose, morph, scale]);
  useEffect(() => {
    if (!floatY || reduceMotion) {
      translateY.value = 0;
      return;
    }
    translateY.value = withRepeat(
      withSequence(
        withTiming(-FLOAT_DISTANCE, { duration: FLOAT_LEG_MS, easing: Easing.inOut(Easing.sin) }),
        withTiming(FLOAT_DISTANCE, { duration: FLOAT_LEG_MS, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [floatY, reduceMotion, translateY]);
  return (
    <Animated.View
      className={cn('items-center justify-center', className)}
      style={{ width: size, height: size, transform: [{ scale }, { translateY }] }}
    >
      <Image
        testID={testID}
        source={MASCOT_SOURCES[pose]}
        style={{ width: size, height: size }}
        contentFit="contain"
        accessibilityLabel={t('common.ninoMascotLabel')}
      />
    </Animated.View>
  );
}
