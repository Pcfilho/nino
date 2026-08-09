import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Screen, Text } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import type { classifyGenerationDegradedState } from '@/lib/generationErrors';
import { cn } from '@/lib/cn';

import { CaptureHeader } from './CaptureHeader';

type DegradedState = ReturnType<typeof classifyGenerationDegradedState>;

interface GenerationErrorScreenProps {
  error: NonNullable<ReturnType<typeof useGeneration>['error']>;
  degraded: DegradedState;
  copiedRequestId: string | null;
  onCopyRequestId: (requestId: string) => void;
  onRetry: () => void;
  onReset: (guidedRetryReason?: DegradedState['guidedRetryReason']) => void;
  onExit: () => void;
  exitLabel: string;
  title: string;
}

export function GenerationErrorScreen({
  error,
  degraded,
  copiedRequestId,
  onCopyRequestId,
  onRetry,
  onReset,
  onExit,
  exitLabel,
  title,
}: GenerationErrorScreenProps) {
  const { t } = useTranslation();
  const systemError = degraded.presentation === 'system';

  return (
    <Screen
      variant="stage"
      testID={systemError ? 'generation-error-system-screen' : 'generation-error-mascot-screen'}
    >
      <CaptureHeader
        showExit
        showTitle
        onExit={onExit}
        exitLabel={exitLabel}
        title={title}
      />
      <View className="flex-1" testID="generation-error-content">
        <View
          className={cn('w-full items-center gap-3', systemError && 'flex-1 justify-center')}
          testID={`generation-error-state-${degraded.kind}`}
        >
          {degraded.titleKey ? (
            <Text testID="generation-error-title" role="title" className="text-center">
              {t(degraded.titleKey)}
            </Text>
          ) : null}
          {systemError ? (
            <Text role="body" className="text-center" testID="generation-error-system-copy">
              {t(degraded.bodyKey)}
            </Text>
          ) : (
            <View
              className="w-full items-center"
              testID={
                degraded.guidedRetryReason
                  ? `generation-error-guard-${degraded.guidedRetryReason}`
                  : 'generation-error-mascot'
              }
            >
              <NinoGuide
                testID="generation-error-guide"
                variant="stage"
                expression={degraded.expression}
                message={t(degraded.bodyKey)}
              />
            </View>
          )}
        </View>
        {error.requestId ? (
          <Pressable
            accessibilityRole="button"
            testID="generation-error-request-id"
            onPress={() => {
              const requestId = error.requestId;
              if (!requestId) return;
              onCopyRequestId(requestId);
            }}
            className="mt-5 items-center px-6 py-2"
          >
            <Text className="text-center text-sm text-foreground">
              {copiedRequestId === error.requestId
                ? t('generation.error.requestIdCopied')
                : t('generation.error.requestId', { id: error.requestId })}
            </Text>
          </Pressable>
        ) : null}
        <View className="mt-auto gap-3">
          {degraded.primaryAction === 'retry' ? (
            <Button
              testID="generation-error-retry"
              variant="primary-gradient"
              size="lg"
              onPress={onRetry}
              title={t('common.retry')}
            />
          ) : degraded.primaryAction === 'choose-photo' ? (
            <Button
              testID="generation-error-reset"
              variant="primary-gradient"
              size="lg"
              onPress={() => onReset(degraded.guidedRetryReason)}
              title={t('generation.error.chooseAnother')}
            />
          ) : (
            <Button
              testID="generation-error-reset"
              size="lg"
              onPress={() => onReset()}
              title={t('generation.error.backToCapture')}
            />
          )}
          {degraded.showRetake ? (
            <Button
              testID="generation-error-retake"
              variant="ghost"
              onPress={() => onReset()}
              title={t('generation.error.chooseAnother')}
            />
          ) : null}
        </View>
      </View>
    </Screen>
  );
}
