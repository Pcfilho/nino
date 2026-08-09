import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Chip, NinoGuide } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import { guidedRetryBodyKey, type GuidedRetryReason } from '@/lib/guidedRetry';

import { GenerationErrorBanner } from './GenerationErrorBanner';

const CAPTURE_TIPS = [
  { key: 'light', emoji: '☀️' },
  { key: 'front', emoji: '👀' },
  { key: 'face', emoji: '🐾' },
] as const;

interface CaptureStartProps {
  guidedHint: GuidedRetryReason | null;
  permissionDenied: boolean;
  bannerError: NonNullable<ReturnType<typeof useGeneration>['error']> | null;
  onRetryGeneration: () => void;
  onTakePhoto: () => void;
  onPickPhoto: () => void;
  onDevGenerate: (mode: 'single' | 'set') => void;
}

export function CaptureStart({
  guidedHint,
  permissionDenied,
  bannerError,
  onRetryGeneration,
  onTakePhoto,
  onPickPhoto,
  onDevGenerate,
}: CaptureStartProps) {
  const { t } = useTranslation();

  return (
    <>
      <View className="flex-1 items-center justify-center gap-5" testID="capture-mascot-hint">
        <NinoGuide
          testID="capture-hint-guide"
          variant="stage"
          expression="resting"
          message={t(guidedHint ? guidedRetryBodyKey(guidedHint) : 'capture.mascotHint')}
        />
        <View className="flex-row flex-wrap justify-center gap-2" testID="capture-tips">
          {CAPTURE_TIPS.map((tip) => (
            <Chip
              key={tip.key}
              testID={`capture-tip-${tip.key}`}
              label={`${tip.emoji} ${t(`capture.tip.${tip.key}`)}`}
            />
          ))}
        </View>
      </View>

      <View className="mt-auto gap-3">
        {bannerError ? (
          <GenerationErrorBanner error={bannerError} onRetry={onRetryGeneration} />
        ) : null}
        {permissionDenied ? (
          <Banner
            testID="capture-permission-denied"
            tone="error"
            message={t('capture.permissionDenied')}
          />
        ) : null}

        <Button
          testID="capture-camera"
          size="lg"
          icon="camera.fill"
          title={t('capture.takePhoto')}
          onPress={onTakePhoto}
        />

        <Button
          testID="capture-library"
          variant="secondary"
          size="lg"
          icon="photo.on.rectangle"
          title={t('capture.pickPhoto')}
          onPress={onPickPhoto}
        />

        {__DEV__ ? (
          <>
            <Button
              testID="dev-generate"
              variant="secondary"
              title={t('capture.devGenerate')}
              onPress={() => onDevGenerate('single')}
            />
            <Button
              testID="dev-generate-set"
              variant="secondary"
              title={t('capture.devGenerateSet')}
              onPress={() => onDevGenerate('set')}
            />
          </>
        ) : null}
      </View>
    </>
  );
}
