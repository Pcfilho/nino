import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, TextFieldInput } from '@/components/ui';

import { StepShell } from '../StepShell';

const PET_NAME_MAX_LENGTH = 80;

export interface NameStepProps {
  initialName?: string;
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

export function NameStep({ initialName = '', onSubmit, onSkip }: NameStepProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialName);
  const trimmed = value.trim();

  function submit() {
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <StepShell
      testID="interview-name"
      expression="duvida"
      message={t('ninoInterview.name.question')}
      onSkip={onSkip}
    >
      <View className="gap-3">
        <TextFieldInput
          testID="interview-name-input"
          accessibilityLabel={t('ninoInterview.name.label')}
          value={value}
          onChangeText={setValue}
          placeholder={t('ninoInterview.name.placeholder')}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          maxLength={PET_NAME_MAX_LENGTH}
          onSubmitEditing={submit}
        />
        <Button
          testID="interview-name-submit"
          title={t('ninoInterview.name.submit')}
          disabled={!trimmed}
          onPress={submit}
        />
      </View>
    </StepShell>
  );
}
