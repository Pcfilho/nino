import { Image } from 'expo-image';
import { forwardRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';

export type ShareCardFormat = 'stories' | 'feed';

const DIMENSIONS: Record<ShareCardFormat, { width: number; height: number }> = {
  stories: { width: 270, height: 480 },
  feed: { width: 360, height: 360 },
};

export const WATERMARK_BAND_HEIGHT = 32;

interface ShareCardProps {
  portraitUrl: string;
  format: ShareCardFormat;
  children?: ReactNode;
}

export const ShareCard = forwardRef<View, ShareCardProps>(function ShareCard(
  { portraitUrl, format, children },
  ref,
) {
  const { t } = useTranslation();
  const { width, height } = DIMENSIONS[format];

  return (
    <View
      ref={ref}
      testID="share-card"
      collapsable={false}
      className="overflow-hidden rounded-card bg-background"
      style={{ width, height }}
    >
      <View style={{ width, height: height - WATERMARK_BAND_HEIGHT }}>
        <Image
          testID="share-card-art"
          source={{ uri: portraitUrl }}
          style={{ width, height: height - WATERMARK_BAND_HEIGHT }}
          contentFit="cover"
        />
        {children}
      </View>
      <View
        testID="share-card-watermark-band"
        className="w-full items-center justify-center bg-night"
        style={{ height: WATERMARK_BAND_HEIGHT }}
      >
        <Text testID="share-card-watermark" className="text-xs font-semibold text-background">
          {t('reveal.watermark')}
        </Text>
      </View>
    </View>
  );
});
