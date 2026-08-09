import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, SheetScreen, Text } from '@/components/ui';
import { type ShareIntent, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import type { ShareCardFormat } from './ShareCard';

export function ShareFormatScreen() {
  const { t } = useTranslation();
  const { intent: intentParam } = useLocalSearchParams<{ intent?: string }>();
  const intent: ShareIntent = intentParam === 'save' ? 'save' : 'share';
  const completeShareChoice = useSheetReturnStore((state) => state.completeShareChoice);

  function choose(format: ShareCardFormat) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    completeShareChoice({ format, intent });
    router.back();
  }

  return (
    <SheetScreen
      testID="share-format-panel"
      footer={
        <>
          <Button
            testID="share-format-stories"
            onPress={() => choose('stories')}
            title={t('reveal.format.stories')}
          />
          <Button
            testID="share-format-feed"
            variant="secondary"
            onPress={() => choose('feed')}
            title={t('reveal.format.feed')}
          />
          <Button
            testID="share-format-cancel"
            variant="ghost"
            onPress={() => router.back()}
            title={t('common.cancel')}
          />
        </>
      }
    >
      <Text role="heading" className="text-center">
        {t(intent === 'save' ? 'reveal.savePanel.title' : 'reveal.sharePanel.title')}
      </Text>
    </SheetScreen>
  );
}
