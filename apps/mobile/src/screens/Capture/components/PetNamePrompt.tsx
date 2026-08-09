import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Text, TextFieldInput } from '@/components/ui';

const PET_NAME_MAX_LENGTH = 80;

interface PetNamePromptProps {
  initialName: string;
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

export function PetNamePrompt({ initialName, onSubmit, onSkip }: PetNamePromptProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialName);
  const trimmed = value.trim();

  function handleSubmit() {
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <View className="mt-6 w-full gap-3" testID="pet-name-prompt">
      <NinoGuide
        testID="pet-name-guide"
        variant="inline"
        expression="celebrating"
        message={t('capture.petName.prompt')}
      />

      <TextFieldInput
        testID="pet-name-input"
        accessibilityLabel={t('capture.petName.label')}
        value={value}
        onChangeText={setValue}
        placeholder={t('capture.petName.placeholder')}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        maxLength={PET_NAME_MAX_LENGTH}
        onSubmitEditing={handleSubmit}
      />

      <Button
        testID="pet-name-submit"
        size="lg"
        disabled={!trimmed}
        onPress={handleSubmit}
        title={t('capture.petName.submit')}
      />

      <Pressable
        accessibilityRole="button"
        testID="pet-name-skip"
        onPress={onSkip}
        className="items-center px-6 py-2"
      >
        <Text className="text-sm font-semibold text-ink-soft">{t('capture.petName.skip')}</Text>
      </Pressable>
    </View>
  );
}
