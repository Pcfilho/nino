import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cn } from '@/lib/cn';

const PULSE_MS = 900;
const PULSE_MIN = 0.5;
const PULSE_RANGE = 0.35;

export interface SkeletonProps {
  testID?: string;
  className?: string;
}

export function Skeleton({ testID, className }: SkeletonProps) {
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: PULSE_MS, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [reduceMotion, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: PULSE_MIN + pulse.value * PULSE_RANGE }));

  const blockClassName = cn('rounded-card bg-muted', className);

  if (reduceMotion) {
    return (
      <View
        testID={testID}
        className={blockClassName}
        style={{ borderCurve: 'continuous', opacity: 1 }}
      />
    );
  }

  return (
    <Animated.View
      testID={testID}
      className={blockClassName}
      style={[{ borderCurve: 'continuous' }, pulseStyle]}
    />
  );
}
