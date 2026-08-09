import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { CartoonReasonStep, type RatingTag, SheetScreen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

export function NewCartoonScreen() {
  const { t } = useTranslation();
  const { petName: rawPetName } = useLocalSearchParams<{ petName?: string }>();
  const petName = rawPetName ?? '';
  const completeNewCartoon = useSheetReturnStore((state) => state.completeNewCartoon);

  useEffect(() => {
    trackWithSession('new_cartoon_opened', { source: 'pet_profile' });
  }, []);

  function confirm(tags: RatingTag[]) {
    trackWithSession('new_cartoon_reason', { tags, skipped: tags.length === 0 });
    completeNewCartoon({ tags });
    router.back();
  }

  return (
    <SheetScreen testID="new-cartoon-screen">
      <CartoonReasonStep
        testIDPrefix="new-cartoon"
        question={t('petProfile.newCartoon.question', { name: petName })}
        hint={t('petProfile.newCartoon.hint')}
        continueLabel={t('petProfile.newCartoon.continue')}
        onConfirm={confirm}
      />
    </SheetScreen>
  );
}
