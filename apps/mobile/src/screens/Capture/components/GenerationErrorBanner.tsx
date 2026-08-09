import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import { classifyGenerationError } from '@/lib/generationErrors';

const ERROR_STICKER = require('../../../../assets/emoji/nino-emoji-preocupado.png') as ImageSource;
const STICKER_SIZE = 32;

export function GenerationErrorBanner({
  error,
  onRetry,
}: {
  error: NonNullable<ReturnType<typeof useGeneration>['error']>;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 150 });
  }, [opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={fadeStyle}>
      <Pressable
        accessibilityRole="button"
        testID="generation-error-banner"
        onPress={onRetry}
        className="flex-row items-center rounded-card bg-muted px-3 py-2.5"
        style={{ borderCurve: 'continuous' }}
      >
        <Image
          testID="generation-error-banner-sticker"
          source={ERROR_STICKER}
          style={{ width: STICKER_SIZE, height: STICKER_SIZE }}
          contentFit="contain"
          accessibilityElementsHidden
        />
        <Text className="ml-2 flex-1 text-sm text-foreground">
          {t(classifyGenerationError(error))}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
