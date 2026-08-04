import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Text, TextFieldInput } from '@/components/ui';

/** Espelha `createPetProfileSchema.name.max(80)` em `packages/shared`. */
const PET_NAME_MAX_LENGTH = 80;

interface PetNamePromptProps {
  initialName: string;
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

/**
 * O Nino pergunta o nome do pet — **depois** do reveal (spec-06 §9.1 linha 8, #341).
 *
 * As duas outras posições foram grelhadas e RECUSADAS, e cada uma tem uma lei que a barra:
 * antes da câmera é teclado antes de qualquer valor entregue (§11.1 / ADR 0002); durante a
 * espera é teclado numa tela onde a imagem pode chegar no meio da digitação, e por isso virou
 * lei da espera: só interação interrompível sem perda, nunca teclado (§9.3 / §11.1). Este
 * componente só monta com o retrato já pintado na tela, então o teclado nunca disputa o clímax.
 *
 * Por que o nome entra: NÃO para criar vínculo (o argumento Finch/Bean foi examinado e
 * descartado no §11.7 — o cachorro já se chama Bidu, digitar registra o vínculo, não o cria).
 * Entra para **personalizar o pico emocional**: com o nome no store, o reveal deixa de ser
 * "ficou pronto" e vira "o Bidu ficou pronto" (`reveal.subtitle`/`reveal.planCta` já
 * interpolam `{{name}}` e já caem em `common.petFallbackName` sem ele).
 *
 * O campo NUNCA é gate: pular é um caminho de primeira classe, sem penalidade e sem pendência.
 */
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

      {/* `TextFieldInput` e não um `TextInput` cru: é o corpo canônico do campo
          (`padroes-de-tela.md` §6), e com ele vem o `placeholderTextColor` fixo em `ink-soft` —
          o mesmo hex que estava aqui, só que agora protegido por cerca em vez de por disciplina. */}
      <TextFieldInput
        testID="pet-name-input"
        accessibilityLabel={t('capture.petName.label')}
        value={value}
        onChangeText={setValue}
        placeholder={t('capture.petName.placeholder')}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        // Mesmo teto do contrato (`createPetProfileSchema.name`, max 80). Sem ele, um nome longo
        // passa na UI e só é recusado pelo 400 do seed, virando tela de erro no pico emocional.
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
