import { useEffect, useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';

const PARTICLE_COLORS = [colors['brand-peach'], colors.mint, colors.sage, colors.primary];
const PARTICLE_SIZE = 8;
const FALL_DURATION_MS = 2200;
const FADE_OUT_MS = 300;
const STAGGER_MIN_MS = 100;
const STAGGER_MAX_MS = 200;
const DEFAULT_PARTICLE_COUNT = 8;

interface ParticleConfig {
  id: number;
  color: string;
  startXPercent: number;
  delay: number;
  rotation: number;
  fallDistance: number;
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function makeParticles(count: number): ParticleConfig[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    color: PARTICLE_COLORS[id % PARTICLE_COLORS.length],
    startXPercent: randomBetween(5, 95),
    delay: id * randomBetween(STAGGER_MIN_MS, STAGGER_MAX_MS),
    rotation: randomBetween(180, 540) * (Math.random() < 0.5 ? -1 : 1),
    fallDistance: randomBetween(140, 220),
  }));
}

function ConfettiParticle({ config, active, testID }: { config: ParticleConfig; active: boolean; testID?: string }) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(0);
  const rotate = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      opacity.value = 0;
      translateY.value = 0;
      rotate.value = 0;
      return;
    }
    opacity.value = withDelay(
      config.delay,
      withSequence(
        withTiming(1, { duration: 120 }),
        withTiming(1, { duration: FALL_DURATION_MS - 120 }),
        withTiming(0, { duration: FADE_OUT_MS }),
      ),
    );
    translateY.value = withDelay(
      config.delay,
      withTiming(config.fallDistance, { duration: FALL_DURATION_MS, easing: Easing.in(Easing.quad) }),
    );
    rotate.value = withDelay(
      config.delay,
      withTiming(config.rotation, { duration: FALL_DURATION_MS, easing: Easing.linear }),
    );
  }, [active, config, opacity, translateY, rotate]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { rotate: `${rotate.value}deg` }],
  }));

  return (
    <Animated.View
      testID={testID}
      style={[
        {
          position: 'absolute',
          top: 0,
          left: `${config.startXPercent}%`,
          width: PARTICLE_SIZE,
          height: PARTICLE_SIZE,
          borderRadius: 2,
          backgroundColor: config.color,
        },
        animatedStyle,
      ]}
    />
  );
}

export interface ConfettiProps extends Pick<ViewProps, 'testID'> {
  /** Dispara a rajada quando passa de false → true. Não repete sozinho (once-through, spec-01 §3). */
  active: boolean;
  /** @default 8 */
  particleCount?: number;
}

// Confete once-through do reveal (spec-01 §3) — componente reutilizável (spec-02 usa a mesma
// celebração em camadas). Cores só dos tokens; roda uma vez por transição active=false→true e
// para (nunca loop); some por completo com Reduce Motion.
export function Confetti({ active, particleCount = DEFAULT_PARTICLE_COUNT, testID }: ConfettiProps) {
  const reduceMotion = useReduceMotion();
  const particles = useMemo(() => makeParticles(particleCount), [particleCount]);

  if (reduceMotion) return null;

  return (
    <View testID={testID} pointerEvents="none" className="absolute inset-0 overflow-hidden">
      {particles.map((particle) => (
        <ConfettiParticle
          key={particle.id}
          config={particle}
          active={active}
          testID={testID ? `${testID}-particle` : undefined}
        />
      ))}
    </View>
  );
}
