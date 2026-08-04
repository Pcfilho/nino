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

// Os mesmos números dos dois shimmers que este bloco substitui (`TypingShimmer` do Dr. Pet e o
// quadro do `GenerationSkeleton`), que já eram idênticos entre si: pulso de opacidade
// 0,5 → 0,85 em 900ms, ida e volta.
const PULSE_MS = 900;
const PULSE_MIN = 0.5;
const PULSE_RANGE = 0.35;

export interface SkeletonProps {
  testID?: string;
  /** Tamanho e raio vêm daqui — o bloco não tem forma própria. */
  className?: string;
}

/**
 * Um bloco que pulsa (`padroes-de-tela.md` §7). Burro de propósito: quem dá tamanho, raio e
 * posição é o `className` do chamador, porque os dois shimmers que ele substitui têm formas
 * completamente diferentes (bolha de 160×44 no chat, quadro de 240×240 na geração) e um
 * componente com forma própria não serviria aos dois.
 *
 * Reduce Motion troca o `Animated.View` por um `View` estático, e não apenas para a animação: o
 * bloco precisa continuar visível e opaco (o shimmer é o único conteúdo do slot), então o
 * estado parado é `opacity: 1`, nunca o meio do pulso.
 */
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
