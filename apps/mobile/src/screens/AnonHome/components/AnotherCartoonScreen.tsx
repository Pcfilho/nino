import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, CartoonReasonStep, type RatingTag, SheetScreen, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { type AnotherCartoonSubject, useSheetReturnStore } from '@/stores/useSheetReturnStore';

export type { AnotherCartoonSubject, RatingTag };

export function AnotherCartoonScreen() {
  const { t } = useTranslation();
  const [step, setStep] = useState<'subject' | 'reason'>('subject');
  const completeAnotherCartoon = useSheetReturnStore((state) => state.completeAnotherCartoon);

  useEffect(() => {
    trackWithSession('another_cartoon_opened');
  }, []);

  function chooseSubject(subject: AnotherCartoonSubject) {
    trackWithSession('another_cartoon_subject', { subject });
    if (subject === 'other_pet') {
      trackWithSession('multi_pet_signal', { source: 'another_cartoon' });
      completeAnotherCartoon({ subject: 'other_pet', tags: [] });
      router.back();
      return;
    }
    setStep('reason');
  }

  function confirmSamePet(tags: RatingTag[]) {
    trackWithSession('another_cartoon_reason', { tags, skipped: tags.length === 0 });
    completeAnotherCartoon({ subject: 'same_pet', tags });
    router.back();
  }

  return step === 'subject' ? (
    <SheetScreen
      testID="another-cartoon-subject"
      footer={
        <>
          <Button
            testID="another-cartoon-same-pet"
            variant="secondary"
            onPress={() => chooseSubject('same_pet')}
            title={t('anonHome.anotherSheet.subject.samePet')}
          />
          <Button
            testID="another-cartoon-other-pet"
            variant="secondary"
            onPress={() => chooseSubject('other_pet')}
            title={t('anonHome.anotherSheet.subject.otherPet')}
          />
        </>
      }
    >
      <Text role="heading">{t('anonHome.anotherSheet.subject.question')}</Text>
    </SheetScreen>
  ) : (
    <SheetScreen testID="another-cartoon-reason-sheet">
      <CartoonReasonStep
        testIDPrefix="another-cartoon"
        question={t('anonHome.anotherSheet.reason.question')}
        hint={t('anonHome.anotherSheet.reason.hint')}
        continueLabel={t('anonHome.anotherSheet.reason.continue')}
        onConfirm={confirmSamePet}
      />
    </SheetScreen>
  );
}
