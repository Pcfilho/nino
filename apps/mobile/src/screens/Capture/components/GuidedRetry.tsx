import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { guidedRetryBodyKey, type GuidedRetryReason } from '@/lib/guidedRetry';

interface GuidedRetryProps {
  reason: GuidedRetryReason;
  onAccept: () => void;
  onDecline: () => void;
  jobId?: string | null;
}

export function GuidedRetry({ reason, onAccept, onDecline, jobId }: GuidedRetryProps) {
  const { t } = useTranslation();

  const offeredRef = useRef(false);
  useEffect(() => {
    if (offeredRef.current) return;
    offeredRef.current = true;
    trackWithSession('guided_retry_offered', { reason, generation_job_id: jobId ?? null });
  }, [jobId, reason]);

  return (
    <View className="mt-5 w-full items-center gap-5" testID="guided-retry">
      <View className="w-full items-center" testID={`guided-retry-reason-${reason}`}>
        <NinoGuide
          testID="guided-retry-guide"
          variant="stage"
          expression="desculpas"
          message={t('reveal.guidedRetry.ownership')}
        />
      </View>

      <Text role="body" className="text-center" testID="guided-retry-hint">
        {t(guidedRetryBodyKey(reason))}
      </Text>

      <Button
        testID="guided-retry-accept"
        variant="primary-gradient"
        size="lg"
        onPress={() => {
          trackWithSession('guided_retry_accepted', { reason, generation_job_id: jobId ?? null });
          onAccept();
        }}
        title={t('reveal.guidedRetry.accept')}
      />

      <Pressable
        accessibilityRole="button"
        testID="guided-retry-decline"
        onPress={() => {
          trackWithSession('guided_retry_declined', { reason, generation_job_id: jobId ?? null });
          onDecline();
        }}
        className="items-center px-6 py-2"
      >
        <Text className="text-sm font-semibold text-ink-soft">
          {t('reveal.guidedRetry.decline')}
        </Text>
      </Pressable>
    </View>
  );
}
