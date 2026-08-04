import type { NinoPose } from '@nino/shared';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
// Caminho direto, NUNCA o barrel `@/components/ui` (irmão do próprio arquivo) — porquê no topo
// de `NinoMascot.tsx`.
import { NinoMascot } from '@/components/ui/NinoMascot';

import { Text } from './Text';

const BLOB_SIZE = 180;
// O mascote precisa cruzar a borda superior do blob (spec-03 §2, emenda Aconchego v2) — o
// contêiner cresce 20pt pra cima do blob pra dar espaço à cabeça/orelhas sem cortar (Frida,
// brief da Onda 1 no #266): blob ancorado em top:20 (borda real ~27pt, blob-a começa em
// y=4/100) e mascote em top:8 — sobra ~19pt de cabeça acima da borda do blob.
const BLOB_TOP_OFFSET = 20;
const MASCOT_TOP_OFFSET = 8;
const CONTAINER_HEIGHT = BLOB_SIZE + BLOB_TOP_OFFSET;
const MASCOT_SIZE_FULL = 112;
const MASCOT_SIZE_COMPACT = 56;
// spec-10 §3 (#395) — terceiro (e último) momento da ordem de adoção do set de emojis
// (rating do reveal #280 → erro #387 → EmptyState compact). Regra de bolso do spec-10 §1:
// micro-momento (≤56pt) usa o emoji rosto-só do Nino, não o mascote de corpo inteiro — só a
// variante CHEIA (≥96pt) continua corpo inteiro. `sono` pareia com o estado `sleeping` do
// mascote (spec-08, #262); qualquer outra pose cai em `sorriso`, o estado "em dia" padrão da
// doutrina "nunca vazio" (spec-03) — não existe par definido pra mais nenhuma pose neste
// momento (mapa §3), então generalizar além disso seria inventar uso que a spec não cobre.
const COMPACT_EMOJI_SOURCES: Partial<Record<NinoPose, ImageSource>> = {
  sleeping: require('../../../assets/emoji/nino-emoji-sono.png') as ImageSource,
};
const COMPACT_EMOJI_DEFAULT = require('../../../assets/emoji/nino-emoji-sorriso.png') as ImageSource;
// 46pt: acima do piso de legibilidade de 24pt medido pelo gate da leva 1 (spec-10 §4) e a
// mesma convenção de avatar/tile compacto já usada em specs 07/11/12 (avatar Dr. Pet, tile de
// próximo cuidado) — não é tamanho novo, é o que o app já usa pra slot pequeno de identidade.
const EMOJI_SIZE_COMPACT = 46;
const ENTRANCE_MS = 250;
const STAGGER_MS = 80;
const RISE_DISTANCE = 8;

// blob-a (pêssego) / blob-b (menta), §6c do direction-aconchego-v2.md — formas DIFERENTES
// entre si, nunca o mesmo path em duas cores.
const TINT_PATHS = {
  peach: BLOB_PATHS.a,
  mint: BLOB_PATHS.b,
} as const;

// Blob orgânico, radial suave (spec-03 §2) — não um disco chapado: mesma família de alpha dos
// blobs do onboarding (sage 0.28 / mint 0.22, spec-06 §2). peach ~0.30-0.35 (achado da Frida no
// #266 — 100% opaco lia como 2 componentes diferentes entre peach e o mint quase invisível);
// mint troca `mint-soft` (quase branco) pelo `mint` saturado, no mesmo alpha do onboarding.
const TINT_COLORS = {
  peach: colors['brand-peach'],
  mint: colors.mint,
} as const;
const TINT_OPACITY = {
  peach: 0.32,
  mint: 0.22,
} as const;

export interface EmptyStateProps {
  title: string;
  body: string;
  /** @default 'full' */
  variant?: 'full' | 'compact';
  /** Cor do blob de fundo (só na variante full). @default 'peach' */
  tint?: keyof typeof TINT_COLORS;
  /** @default 'resting' */
  expression?: NinoPose;
  /** Cutout do Companheiro (cartoon do pet) — quando ausente, cai no mascote de marca (Arquétipo). */
  portraitUrl?: string | null;
  ctaLabel?: string;
  onPressCta?: () => void;
  testID?: string;
}

// Padrão único "nunca vazio" (spec-03) — substitui as caixas "Nenhum registro ainda." ad hoc.
// Variante compact é a versão inline (ex. agenda do dia), sem blob nem CTA por padrão.
export function EmptyState({
  title,
  body,
  variant = 'full',
  tint = 'peach',
  expression = 'resting',
  portraitUrl,
  ctaLabel,
  onPressCta,
  testID,
}: EmptyStateProps) {
  const reduceMotion = useReduceMotion();
  const targetBlobOpacity = TINT_OPACITY[tint];
  const blobOpacity = useSharedValue(reduceMotion ? targetBlobOpacity : 0);
  const mascotOpacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      blobOpacity.value = targetBlobOpacity;
      mascotOpacity.value = 1;
      return;
    }
    blobOpacity.value = withTiming(targetBlobOpacity, { duration: ENTRANCE_MS });
    mascotOpacity.value = withDelay(STAGGER_MS, withTiming(1, { duration: ENTRANCE_MS }));
  }, [reduceMotion, blobOpacity, mascotOpacity, targetBlobOpacity]);

  // Fade+rise (spec-03 §5, emenda #268): a mesma progressão da opacidade vira o deslocamento —
  // sem shared value nova. blobOpacity converge pro alpha-alvo (não 1), daí a normalização.
  const blobStyle = useAnimatedStyle(() => ({
    opacity: blobOpacity.value,
    transform: [{ translateY: (1 - blobOpacity.value / targetBlobOpacity) * RISE_DISTANCE }],
  }));
  const mascotAnimatedStyle = useAnimatedStyle(() => ({
    opacity: mascotOpacity.value,
    transform: [{ translateY: (1 - mascotOpacity.value) * RISE_DISTANCE }],
  }));

  const mascotSize = variant === 'full' ? MASCOT_SIZE_FULL : MASCOT_SIZE_COMPACT;
  const mascot = portraitUrl ? (
    <Image
      testID={testID ? `${testID}-mascot` : undefined}
      source={{ uri: portraitUrl }}
      style={{ width: mascotSize, height: mascotSize }}
      contentFit="contain"
    />
  ) : variant === 'compact' ? (
    <Image
      testID={testID ? `${testID}-mascot` : undefined}
      source={COMPACT_EMOJI_SOURCES[expression] ?? COMPACT_EMOJI_DEFAULT}
      style={{ width: EMOJI_SIZE_COMPACT, height: EMOJI_SIZE_COMPACT }}
      contentFit="contain"
      accessibilityElementsHidden
    />
  ) : (
    <NinoMascot
      testID={testID ? `${testID}-mascot` : undefined}
      size={mascotSize}
      pose={expression}
    />
  );

  const cta =
    ctaLabel && onPressCta ? (
      <Pressable
        testID={testID ? `${testID}-cta` : undefined}
        onPress={onPressCta}
        className="mt-4 items-center rounded-full bg-primary px-6 py-3"
      >
        <Text className="font-semibold text-primary-foreground">{ctaLabel}</Text>
      </Pressable>
    ) : null;

  if (variant === 'compact') {
    return (
      <View testID={testID} className="flex-row items-center gap-3">
        <Animated.View style={mascotAnimatedStyle}>{mascot}</Animated.View>
        <View className="flex-1">
          <Text className="font-bold text-foreground">{title}</Text>
          <Text numberOfLines={2} className="mt-1 text-sm text-ink-soft">
            {body}
          </Text>
          {cta}
        </View>
      </View>
    );
  }

  return (
    <View testID={testID} className="items-center px-6 py-4">
      <View className="items-center" style={{ width: BLOB_SIZE, height: CONTAINER_HEIGHT }}>
        <Animated.View
          testID={testID ? `${testID}-blob` : undefined}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            blobStyle,
            {
              position: 'absolute',
              top: BLOB_TOP_OFFSET,
              width: BLOB_SIZE,
              height: BLOB_SIZE,
            },
          ]}
        >
          <Svg width={BLOB_SIZE} height={BLOB_SIZE} viewBox="0 0 100 100">
            <Path testID={testID ? `${testID}-blob-shape` : undefined} d={TINT_PATHS[tint]} fill={TINT_COLORS[tint]} />
          </Svg>
        </Animated.View>
        <Animated.View style={[mascotAnimatedStyle, { position: 'absolute', top: MASCOT_TOP_OFFSET }]}>
          {mascot}
        </Animated.View>
      </View>
      <Text className="mt-3 text-center font-bold text-foreground">{title}</Text>
      <Text numberOfLines={2} className="mt-1 text-center text-sm text-ink-soft">
        {body}
      </Text>
      {cta}
    </View>
  );
}
