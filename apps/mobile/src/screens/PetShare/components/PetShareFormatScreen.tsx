import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, SheetScreen, Text } from '@/components/ui';
import type { ShareCardFormat } from '@/screens/Capture/components/ShareCard';
import { type PetShareTemplate, useSheetReturnStore } from '@/stores/useSheetReturnStore';

export function PetShareFormatScreen() {
  const { t } = useTranslation();
  const { template: rawTemplate } = useLocalSearchParams<{ template?: string }>();
  const template: PetShareTemplate = rawTemplate === 'birthday' ? 'birthday' : 'identity';
  const completePetShareChoice = useSheetReturnStore((state) => state.completePetShareChoice);

  function choose(format: ShareCardFormat) {
    completePetShareChoice({ template, format });
    router.back();
  }

  return (
    <SheetScreen
      testID="pet-share-format-panel"
      footer={
        <>
          <Button
            testID="pet-share-format-stories"
            onPress={() => choose('stories')}
            title={t('reveal.format.stories')}
          />
          <Button
            testID="pet-share-format-feed"
            variant="secondary"
            onPress={() => choose('feed')}
            title={t('reveal.format.feed')}
          />
          <Button
            testID="pet-share-format-cancel"
            variant="ghost"
            onPress={() => router.back()}
            title={t('common.cancel')}
          />
        </>
      }
    >
      <Text role="heading" className="text-center">
        {t('reveal.sharePanel.title')}
      </Text>
    </SheetScreen>
  );
}
