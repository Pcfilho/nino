import { useEffect, useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';

const POINT_SIZE = 6;
const CYCLE_MS = 2600; // dentro da janela 2.2-3s da spec-01 §3
const REPEAT_COUNT = 3; // 3 × 2.6s ≈ 7.8s — assenta "após ~6s", finito (não -1: nunca solta timer pendente)
const DEFAULT_COUNT = 3;

// Posições relativas fixas perto do herói (não aleatórias — sempre o mesmo desenho, só o timing
// de cada ponto varia via stagger).
const POSITIONS = [
  { top: 8, left: 12 },
  { top: 18, left: 82 },
  { top: 70, left: 88 },
] as const;

interface SparklePointConfig {
  id: number;
  top: number;
  left: number;
  delay: number;
}

function SparklePoint({ config, active, testID }: { config: SparklePointConfig; active: boolean; testID?: string }) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.6);

  useEffect(() => {
    if (!active) {
      opacity.value = 0;
      scale.value = 0.6;
      return;
    }
    opacity.value = withDelay(
      config.delay,
      withRepeat(withSequence(withTiming(1, { duration: CYCLE_MS / 2 }), withTiming(0, { duration: CYCLE_MS / 2 })), REPEAT_COUNT, false),
    );
    scale.value = withDelay(
      config.delay,
      withRepeat(withSequence(withTiming(1.2, { duration: CYCLE_MS / 2 }), withTiming(0.6, { duration: CYCLE_MS / 2 })), REPEAT_COUNT, false),
    );
  }, [active, config, opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { rotate: '45deg' }],
  }));

  return (
    <Animated.View
      testID={testID}
      style={[
        {
          position: 'absolute',
          top: `${config.top}%`,
          left: `${config.left}%`,
          width: POINT_SIZE,
          height: POINT_SIZE,
          backgroundColor: colors['peach-highlight'],
        },
        animatedStyle,
      ]}
    />
  );
}

export interface SparklesProps extends Pick<ViewProps, 'testID'> {
  /** Dispara o twinkle quando passa de false → true — mesma gating do Confetti (onLoad da imagem). */
  active: boolean;
  /** @default 3 */
  count?: number;
}

// Sparkles do reveal (spec-01 §3) — 2-3 pontos twinkle perto do herói, assentam sozinhos após
// ~6s (repeat finito, não solto). Some por completo com Reduce Motion.
export function Sparkles({ active, count = DEFAULT_COUNT, testID }: SparklesProps) {
  const reduceMotion = useReduceMotion();
  const points = useMemo(
    () =>
      Array.from({ length: count }, (_, id) => ({
        id,
        ...POSITIONS[id % POSITIONS.length],
        delay: id * 150,
      })),
    [count],
  );

  if (reduceMotion) return null;

  return (
    <View testID={testID} pointerEvents="none" className="absolute inset-0">
      {points.map((point) => (
        <SparklePoint key={point.id} config={point} active={active} testID={testID ? `${testID}-point` : undefined} />
      ))}
    </View>
  );
}
