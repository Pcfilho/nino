import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Text, TextFieldInput } from '@/components/ui';

export interface DrPetComposerProps {
  draft: string;
  onChangeDraft: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  offline: boolean;
  placeholder: string;
  quotaHint?: string | null;
  quickQuestions?: ReactNode;
}

export function DrPetComposer({
  draft,
  onChangeDraft,
  onSend,
  sending,
  offline,
  placeholder,
  quotaHint = null,
  quickQuestions = null,
}: DrPetComposerProps) {
  const { t } = useTranslation();
  const blocked = offline || sending || draft.trim().length === 0;

  return (
    <View className="gap-3 border-t border-border bg-background px-6 pb-2 pt-3">
      {quickQuestions}
      <View className="flex-row items-end gap-2">
        <TextFieldInput
          testID="dr-pet-input"
          value={draft}
          onChangeText={onChangeDraft}
          placeholder={placeholder}
          editable={!offline}
          multiline
          className="max-h-28 flex-1 py-3"
        />
        <Button
          testID="dr-pet-send"
          variant="confirm"
          title={sending ? t('drPet.sending') : t('drPet.send')}
          loading={sending}
          disabled={blocked}
          onPress={onSend}
        />
      </View>
      {quotaHint ? (
        <Text role="caption" testID="dr-pet-quota-hint">
          {quotaHint}
        </Text>
      ) : null}
    </View>
  );
}
