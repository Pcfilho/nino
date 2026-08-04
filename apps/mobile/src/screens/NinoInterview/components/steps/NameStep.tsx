import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, TextFieldInput } from '@/components/ui';

import { StepShell } from '../StepShell';

/** Espelha `updatePetProfileSchema.name.max(80)` em `packages/shared`. */
const PET_NAME_MAX_LENGTH = 80;

export interface NameStepProps {
  /** O que ele já tinha respondido. Voltar (§9.5) só corrige se o campo volta preenchido. */
  initialName?: string;
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

/**
 * A SEGUNDA chance de dar nome ao pet (#341).
 *
 * Só monta pra quem pulou o nome no reveal. Antes da #341 esse tutor ficava sem pet nenhum (o
 * seed estourava `missing_name`); agora o pet nasce com `common.petFallbackName` e este passo é
 * o único lugar do funil onde ele deixa de ser "seu pet" pra sempre. Sem ele, a conta inteira
 * seguiria com um plano de cuidado que fala "seu pet" em toda linha, sem saída dentro do fluxo.
 *
 * Ele vem PRIMEIRO na entrevista porque todos os passos seguintes interpolam `{{name}}`: perguntar
 * a idade "do seu pet" e só depois descobrir que ele se chama Bidu inverte a conversa.
 *
 * É o único passo com teclado, e isso é aceitável exatamente aqui e em nenhum outro: a lei de
 * "nenhuma pergunta abre teclado" (§9.3 / §11.1) protege o CLÍMAX (a espera e o reveal), e este
 * passo roda depois do signup, com o cartoon já entregue. Continua pulável como todo o resto.
 */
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
        {/* `TextFieldInput` (o corpo do campo) e não `TextField`: quem rotula o campo aqui é a
            PERGUNTA do Nino, logo acima. Um rótulo "Nome do pet" repetido embaixo dela devolveria
            à tela a cara de formulário que esta entrevista existe pra não ter. O VoiceOver
            continua servido pelo `accessibilityLabel`. */}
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
