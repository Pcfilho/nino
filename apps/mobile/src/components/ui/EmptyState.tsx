import type { NinoPose } from '@nino/shared';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { NinoMascot } from '@/components/ui/NinoMascot';

import { Text } from './Text';

const BLOB_SIZE = 180;
const BLOB_TOP_OFFSET = 20;
const MASCOT_TOP_OFFSET = 8;
const CONTAINER_HEIGHT = BLOB_SIZE + BLOB_TOP_OFFSET;
const MASCOT_SIZE_FULL = 112;
const MASCOT_SIZE_COMPACT = 56;
const COMPACT_EMOJI_SOURCES: Partial<Record<NinoPose, ImageSource>> = {
  sleeping: require('../../../assets/emoji/nino-emoji-sono.png') as ImageSource,
};
const COMPACT_EMOJI_DEFAULT = require('../../../assets/emoji/nino-emoji-sorriso.png') as ImageSource;
const EMOJI_SIZE_COMPACT = 46;
const ENTRANCE_MS = 250;
const STAGGER_MS = 80;
const RISE_DISTANCE = 8;

const TINT_PATHS = {
  peach: BLOB_PATHS.a,
  mint: BLOB_PATHS.b,
} as const;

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
  variant?: 'full' | 'compact';
  tint?: keyof typeof TINT_COLORS;
  expression?: NinoPose;
  portraitUrl?: string | null;
  ctaLabel?: string;
  onPressCta?: () => void;
  testID?: string;
}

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
