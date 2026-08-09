import type { NinoPose } from '@nino/shared';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { NinoGuide, Skeleton } from '@/components/ui';

const MESSAGE_INTERVAL_MS = 2200;

const POSE_CYCLE: NinoPose[] = ['pensando', 'desenhando', 'pintando'];

const PHOTO_FADED_OPACITY = 0.4;

interface GenerationSkeletonProps {
  petName?: string;
  photoDataUrl?: string | null;
}

export function GenerationSkeleton({ petName, photoDataUrl }: GenerationSkeletonProps) {
  const { t } = useTranslation();
  const name = petName?.trim() ?? '';
  const firstMessage = name
    ? t('capture.generating.step1Named', { nome: name })
    : t('capture.generating.step1');
  const messages = [
    firstMessage,
    ...(t('capture.generating.steps', { returnObjects: true }) as string[]),
  ];
  const [messageIndex, setMessageIndex] = useState(0);
  const pose = POSE_CYCLE[messageIndex % POSE_CYCLE.length];

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((current) => (current + 1) % messages.length);
    }, MESSAGE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [messages.length]);

  return (
    <View className="mt-6 flex-1 items-center gap-5" testID="capture-generating">
      <NinoGuide
        testID="capture-generating-guide"
        variant="stage"
        expression={pose}
        message={messages[messageIndex]}
      />

      {photoDataUrl ? (
        <View
          className="w-full flex-1 overflow-hidden rounded-card bg-muted"
          style={{ borderCurve: 'continuous' }}
          testID="capture-generating-frame"
        >
          <Image
            testID="capture-generating-photo"
            source={{ uri: photoDataUrl }}
            style={{ width: '100%', height: '100%', opacity: PHOTO_FADED_OPACITY }}
            contentFit="cover"
          />
        </View>
      ) : (
        <Skeleton testID="capture-generating-frame" className="w-full flex-1" />
      )}
    </View>
  );
}
