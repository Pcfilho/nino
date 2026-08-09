import { Image } from 'expo-image';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button } from '@/components/ui';
import type { LocalCartoon } from '@/lib/localCartoon';
import { ShareCard } from '@/screens/Capture/components/ShareCard';
import type { ShareCorridorExecutor } from '@/screens/Capture/components/useShareCorridorExecutor';

export interface CartoonShowcaseProps {
  cartoon: LocalCartoon;
  executor: ShareCorridorExecutor;
  storiesRef: RefObject<View | null>;
  feedRef: RefObject<View | null>;
  onOpenShareFormat: (intent: 'share' | 'save') => void;
}

export function CartoonShowcase({
  cartoon,
  executor,
  storiesRef,
  feedRef,
  onOpenShareFormat,
}: CartoonShowcaseProps) {
  const { t } = useTranslation();

  return (
    <View className="w-full gap-5">
      <Image
        testID="anon-home-cartoon"
        source={{ uri: cartoon.uri }}
        contentFit="contain"
        accessibilityLabel={t('anonHome.cartoonAlt')}
        style={{ width: '100%', aspectRatio: 1, borderRadius: 24 }}
      />

      <View pointerEvents="none" style={{ position: 'absolute', left: -9999, top: -9999 }}>
        <ShareCard ref={storiesRef} portraitUrl={cartoon.uri} format="stories" />
        <ShareCard ref={feedRef} portraitUrl={cartoon.uri} format="feed" />
      </View>

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            testID="anon-home-share"
            variant="secondary"
            title={t('anonHome.share')}
            disabled={executor.busy}
            onPress={() => onOpenShareFormat('share')}
          />
        </View>
        <View className="flex-1">
          <Button
            testID="anon-home-save"
            variant="secondary"
            title={t('anonHome.save')}
            disabled={executor.busy}
            onPress={() => onOpenShareFormat('save')}
          />
        </View>
      </View>

      {executor.saved ? (
        <Banner tone="success" testID="anon-home-save-success" message={t('reveal.saveSuccess')} />
      ) : null}

      {executor.error ? (
        <Banner
          tone="error"
          testID="anon-home-share-error"
          message={executor.error}
          action={
            executor.deniedFormat && !executor.busy
              ? {
                  label: t('reveal.shareInstead'),
                  onPress: () =>
                    void executor.runFormat(executor.deniedFormat!, 'share', cartoon.jobId),
                }
              : undefined
          }
        />
      ) : null}
    </View>
  );
}
