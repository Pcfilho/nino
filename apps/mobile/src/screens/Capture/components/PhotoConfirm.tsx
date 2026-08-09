import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, NinoGuide } from '@/components/ui';

export interface PhotoConfirmProps {
  dataUrl: string;
  source: 'camera' | 'library';
  onConfirm: () => void;
  onRetake: () => void;
}

export function PhotoConfirm({ dataUrl, source, onConfirm, onRetake }: PhotoConfirmProps) {
  const { t } = useTranslation();

  return (
    <View className="mt-2 flex-1 items-center" testID="photo-confirm">
      <NinoGuide
        testID="photo-confirm-guide"
        variant="inline"
        expression="duvida"
        message={t('capture.confirm.guide')}
      />

      <View
        className="mt-4 min-h-[260px] w-full flex-1 overflow-hidden rounded-card bg-muted"
        testID="photo-confirm-preview-frame"
      >
        <Image
          testID="photo-confirm-preview"
          source={{ uri: dataUrl }}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
        />
      </View>

      <View className="mt-5 w-full gap-3">
        <Button
          testID="photo-confirm-use"
          size="lg"
          onPress={onConfirm}
          title={t('capture.confirm.useThis')}
        />

        <Button
          testID="photo-confirm-retake"
          variant="secondary"
          size="lg"
          onPress={onRetake}
          title={t(
            source === 'camera' ? 'capture.confirm.retakeCamera' : 'capture.confirm.retakeLibrary',
          )}
        />
      </View>
    </View>
  );
}
