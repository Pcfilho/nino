import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Text, TextFieldInput } from '@/components/ui';

export interface DrPetComposerProps {
  draft: string;
  onChangeDraft: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  /** Sem rede: o campo para de aceitar texto e o placeholder diz a verdade (spec-07 §7). */
  offline: boolean;
  placeholder: string;
  /** Linha discreta sob o input. `null` = nada — contador permanente vira ansiedade (§6). */
  quotaHint?: string | null;
  /** Os chips de pergunta rápida quando a conversa já começou (§4). */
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
        {/* `confirm` (teal) e não `primary`: neste espaço a regra "um CTA laranja por tela" vira
            ZERO (spec-07 §1) — chat não é funil, e o laranja é a cor de quem quer converter. */}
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
