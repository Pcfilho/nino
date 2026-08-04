import type { NinoPose } from '@nino/shared';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Animated, { Easing, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cn } from '@/lib/cn';

// NÃO acrescente `NinoMascot` a `components/ui/index.ts`. Ele é o único primitivo desta pasta que
// fica FORA do barrel, de propósito: todo consumidor o importa pelo caminho direto
// `@/components/ui/NinoMascot`. O barrel é um único módulo cujo alcance é tudo o que ele vier a
// exportar — e este arquivo é visto por ~9 telas, incluindo `capture.tsx` e `DrPetChat`, então
// abrir essa porta faz cada uma delas carregar o barrel inteiro. Já custou caro uma vez: pelo
// barrel de `screens/Onboarding/components` o mascote arrastava `AuthProvider` → `@clerk/expo`
// real, que abre um MessagePort que nunca fecha e trava o worker do Jest (CI, review #180). Trocar
// o import direto pelo barrel "para padronizar" reabre exatamente esse defeito, e ele não aparece
// em tipo nem em diff. Cerca mecânica: `scripts/check-nino-mascot-imports.js` exige especificador
// terminado em `/NinoMascot` e reprova qualquer barrel que o reexporte.

export interface NinoMascotProps {
  size?: number;
  className?: string;
  /** NinoExpression (estado computado pelo backend) OU NinoReaction (escolhida pela tela). */
  pose?: NinoPose;
  morph?: boolean;
  testID?: string;
  /** Flutuação contínua sutil (spec-06 §2) — só onde o mascote é protagonista (onboarding). */
  floatY?: boolean;
}

const FLOAT_LEG_MS = 2400; // metade do ciclo de 4.8s da spec
const FLOAT_DISTANCE = 8;

// Um estado por NinoPose (packages/shared/src/contracts/nino-evolution.ts — NinoExpression ∪
// NinoReaction), gerado pelo pipeline nb.mjs a partir do retrato canônico n1b-peach (#223,
// Pesquisador) — mesma âncora de pose/corpo travada entre os 3, só a expressão muda. `archetype`
// não afeta o visual: é só tom (A/B/C do onboarding, #207), Nino continua o mesmo mascote em
// qualquer arquétipo.
// duvida/desculpas/guiando: reactions do adendo mascote-guia (#296/#297), mesma âncora
// (nino-resting.png), medidas por área de alfa contra as referências antes de fechar.
// pensando/desenhando/pintando: ciclo de loading da spec 13 (#317/#318) — mesma âncora,
// medidas pela régua de enquadramento pós-#302 (base/centroide-x/margem, altura só backstop).
// concerned/sleeping/sleeping-zzz (spec-08, gate de arte 2026-07-21, #262): arte do Arquétipo
// (mini-set free, spec-08 §2) gerada pelo Pesquisador em `.context/design-gen/mascot-states/`,
// canônicos `nino-concerned-3`/`nino-sleeping-1`; `sleeping-zzz` é a variante `nino-sleeping-2`
// (decisão (c) do gate — zzz só no NinoBondCard, sleeping normal no resto). Gatilho/precedência
// de quando cada um aparece (spec-08 §1) é issue própria de lógica, fora do escopo do #262.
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

/** Mascote Nino (gato siamês da marca) — retrato real, um asset por estado de expressão. */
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
    // reverse:false (N2, #266) — com reverse:true o withRepeat tocava a sequência de 2 legs e
    // depois a REPETIA de trás pra frente, virando um ciclo de 4 legs (~9.6s, ritmo irregular
    // 8/16/16/8pt) em vez do ciclo uniforme de 4.8s da spec-06 §2. Sem reverse, cada leg sempre
    // anima pro seu alvo fixo (-8 depois +8), então o vaivém já é uniforme sozinho.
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
