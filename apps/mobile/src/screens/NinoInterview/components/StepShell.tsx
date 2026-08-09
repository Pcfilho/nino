import type { NinoPose } from '@nino/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Button, NinoGuide } from '@/components/ui';

export interface StepShellProps {
  message: string;
  expression?: NinoPose;
  children: ReactNode;
  onSkip?: () => void;
  onBack?: () => void;
  testID: string;
}

export function StepShell({
  message,
  expression = 'guiando',
  children,
  onSkip,
  onBack,
  testID,
}: StepShellProps) {
  const { t } = useTranslation();
  return (
    <View className="flex-1" testID={testID}>
      {onBack ? (
        <View className="self-start">
          <Button
            variant="ghost"
            accessibilityLabel={t('common.back')}
            testID={`${testID}-back`}
            onPress={onBack}
            title={t('common.back')}
          />
        </View>
      ) : null}
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 pb-5"
        showsVerticalScrollIndicator={false}
      >
        <NinoGuide message={message} expression={expression} variant="stage" />
        {children}
      </ScrollView>
      {onSkip ? (
        <Button
          variant="ghost"
          testID={`${testID}-skip`}
          onPress={onSkip}
          title={t('ninoInterview.skip')}
        />
      ) : null}
    </View>
  );
}
