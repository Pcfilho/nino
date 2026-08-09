import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Skeleton, Text } from '@/components/ui';

const MESSAGE_INTERVAL_MS = 2200;

export function TypingShimmer() {
  const { t } = useTranslation();
  const messages = t('drPet.thinking', { returnObjects: true }) as string[];
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((current) => (current + 1) % messages.length);
    }, MESSAGE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [messages.length]);

  return (
    <View className="max-w-[80%] items-start self-start" testID="dr-pet-typing">
      <Skeleton className="h-11 w-40" />
      <Animated.View key={messageIndex} entering={FadeIn.duration(250)} exiting={FadeOut.duration(200)}>
        <Text role="caption" className="mt-1" testID="dr-pet-typing-message">
          {messages[messageIndex]}
        </Text>
      </Animated.View>
    </View>
  );
}
