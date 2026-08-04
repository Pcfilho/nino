import type { NinoPose } from '@nino/shared';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cn } from '@/lib/cn';
// Caminho direto, NUNCA o barrel `@/components/ui` — o porquê (e o que já custou) está no topo
// de `NinoMascot.tsx`. Este arquivo é o gargalo por onde quase todo o app vê o mascote, então
// "padronizar" este import é o que trava o Jest de várias telas de uma vez.
import { NinoMascot } from '@/components/ui/NinoMascot';

import { Text } from './Text';

export interface NinoGuideProps {
  message: string;
  expression?: NinoPose;
  variant?: 'inline' | 'stage';
  side?: 'left' | 'right';
  /**
   * Repassado ao mascote (`NinoMascot.morph`): encolhe pra 0.84 na saída da tela. Existe porque
   * o welcome (#604) traz consigo a transição de saída da PRIMEIRA tela do hook — sem o
   * repasse, migrar a tela pro balão apagaria a animação em silêncio, que é o tipo de perda que
   * nenhum teste e nenhum diff mostram.
   */
  morph?: boolean;
  testID?: string;
}

const INLINE_SIZE = 88;
/**
 * Mascote do `stage` (canon §2.2). Exportado porque a tela que põe AMBIENTE atrás do mascote
 * precisa ancorar pela MESMA medida: dois literais `160` desalinham as âncoras dos blobs sem
 * quebrar teste nenhum (achado do #266, que agora vale do lado de fora do componente).
 */
export const NINO_GUIDE_STAGE_MASCOT_SIZE = 160;

function Bubble({ message, stage }: { message: string; stage: boolean }) {
  return (
    <View
      className={cn(
        'border border-border bg-card px-[14px] py-3',
        stage ? 'w-full max-w-[260px]' : 'mt-[6px] flex-1',
      )}
      style={{ borderRadius: 18, borderCurve: 'continuous' }}
      testID="nino-guide-bubble"
      accessibilityLabel={message}
    >
      <View
        pointerEvents="none"
        className={cn(
          'absolute h-[10px] w-[10px] border-l border-t border-border bg-card',
          stage
            ? '-top-[6px] left-1/2 -ml-[5px] rotate-45'
            : '-left-[6px] top-[19px] -rotate-45',
        )}
      />
      <Text className={cn('text-[15px] leading-[21px] text-foreground', stage && 'text-center')}>
        {message}
      </Text>
    </View>
  );
}

function ContactShadow() {
  return (
    <View className="-mt-5 h-4 w-24" pointerEvents="none">
      <Svg width={96} height={16}>
        <Defs>
          <RadialGradient id="nino-contact-shadow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={colors['brand-peach']} stopOpacity={0.3} />
            <Stop offset="100%" stopColor={colors['brand-peach']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={48} cy={8} rx={48} ry={8} fill="url(#nino-contact-shadow)" />
      </Svg>
    </View>
  );
}

export function NinoGuide({
  message,
  expression = 'resting',
  variant = 'inline',
  side = 'left',
  morph = false,
  testID = 'nino-guide',
}: NinoGuideProps) {
  const reduceMotion = useReduceMotion();
  const stage = variant === 'stage';
  const mascotOpacity = useSharedValue(0);
  const mascotY = useSharedValue(reduceMotion ? 0 : 8);
  const bubbleOpacity = useSharedValue(0);
  const bubbleY = useSharedValue(reduceMotion ? 0 : 8);
  const floatY = useSharedValue(0);

  useEffect(() => {
    mascotOpacity.value = withTiming(1, { duration: 250 });
    bubbleOpacity.value = withDelay(80, withTiming(1, { duration: 250 }));
    if (!reduceMotion) {
      mascotY.value = withTiming(0, { duration: 250, easing: Easing.out(Easing.ease) });
      bubbleY.value = withDelay(80, withTiming(0, { duration: 250, easing: Easing.out(Easing.ease) }));
      if (stage) {
        floatY.value = withRepeat(
          withSequence(withTiming(-4, { duration: 2400 }), withTiming(4, { duration: 2400 })),
          -1,
          true,
        );
      }
    }
  }, [bubbleOpacity, bubbleY, floatY, mascotOpacity, mascotY, reduceMotion, stage]);

  const mascotStyle = useAnimatedStyle(() => ({
    opacity: mascotOpacity.value,
    transform: [{ translateY: mascotY.value + floatY.value }],
  }));
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: bubbleOpacity.value,
    transform: [{ translateY: bubbleY.value }],
  }));

  const mascot = (
    <Animated.View
      style={mascotStyle}
      testID="nino-guide-mascot"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <NinoMascot
        size={stage ? NINO_GUIDE_STAGE_MASCOT_SIZE : INLINE_SIZE}
        pose={expression}
        morph={morph}
      />
    </Animated.View>
  );

  if (stage) {
    return (
      <View className="w-full items-center" testID={testID}>
        {mascot}
        <ContactShadow />
        <Animated.View className="mt-[10px] w-full items-center" style={bubbleStyle}>
          <Bubble message={message} stage />
        </Animated.View>
      </View>
    );
  }

  const bubble = (
    <Animated.View className="flex-1" style={bubbleStyle}>
      <Bubble message={message} stage={false} />
    </Animated.View>
  );
  return (
    <View
      className={cn('w-full flex-row items-start gap-3', side === 'right' && 'flex-row-reverse')}
      testID={testID}
    >
      {side === 'left' ? mascot : bubble}
      {side === 'left' ? bubble : mascot}
    </View>
  );
}
