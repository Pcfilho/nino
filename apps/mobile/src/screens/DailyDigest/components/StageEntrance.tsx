import { useEffect, type ReactNode } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';

// A régua da spec-11 §7, que é a mesma da spec-03: fade+rise de 250ms, 80ms de stagger entre os
// blocos. Sem confete e sem bounce — a camada de festa mora no sheet da última dose (spec-02 §4),
// e a Hoje all-done é o afterglow.
const ENTRANCE_MS = 250;
const STAGGER_MS = 80;
const RISE_DISTANCE = 8;

export interface StageEntranceProps {
  /** Posição do bloco no palco — é ela que vira o atraso do stagger. */
  index?: number;
  children: ReactNode;
  testID?: string;
}

/**
 * A entrada dos blocos do palco. Reduce Motion não atrasa nem desloca nada: os blocos aparecem
 * juntos e opacos (spec-11 §7), porque aqui a animação é acabamento, nunca informação.
 */
export function StageEntrance({ index = 0, children, testID }: StageEntranceProps) {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(index * STAGGER_MS, withTiming(1, { duration: ENTRANCE_MS }));
  }, [index, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * RISE_DISTANCE }],
  }));

  return (
    <Animated.View testID={testID} style={style}>
      {children}
    </Animated.View>
  );
}
