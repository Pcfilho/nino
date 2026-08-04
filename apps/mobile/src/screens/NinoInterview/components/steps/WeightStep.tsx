import type { Species } from '@nino/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ChoiceList, Text, TextFieldInput } from '@/components/ui';

import {
  parseWeightKgInput,
  WEIGHT_BANDS,
  type WeightBand,
  weightScaleFor,
} from '../../carePlan';
import { StepShell } from '../StepShell';

export interface WeightStepProps {
  petName: string;
  species: Species | null;
  onSelect: (band: WeightBand) => void;
  /** O caminho preferido (pedido do Paulo: "por conta das medicações") — número em kg. */
  onSubmitWeight: (weightKg: number) => void;
  onSkip: () => void;
  onBack?: () => void;
  /** O que ele já tinha respondido pela faixa, pra quem voltou ver no que tocou. */
  selected?: WeightBand | null;
  /** O que ele já tinha digitado, pra quem voltou ver o número de novo no campo. */
  selectedWeightKg?: number | null;
}

/**
 * Digitar é o caminho preferido (peso vira dado de verdade, não só porte); a faixa continua
 * como atalho pra quem não sabe o número de cabeça na hora. Nenhum dos dois bloqueia — pular
 * segue disponível como em todo passo (ADR 0007).
 */
export function WeightStep({
  petName,
  species,
  onSelect,
  onSubmitWeight,
  onSkip,
  onBack,
  selected,
  selectedWeightKg,
}: WeightStepProps) {
  const { t } = useTranslation();
  const scale = weightScaleFor(species);
  const [text, setText] = useState(selectedWeightKg != null ? String(selectedWeightKg) : '');
  const parsed = parseWeightKgInput(text);

  function submit() {
    if (parsed === null) return;
    onSubmitWeight(parsed);
  }

  return (
    <StepShell
      testID="interview-weight"
      message={t('ninoInterview.weight.question', { name: petName })}
      onSkip={onSkip}
      onBack={onBack}
    >
      <View className="gap-3">
        {/* Sem rótulo visível, mesmo motivo do passo do nome: a pergunta do Nino é o rótulo. */}
        <TextFieldInput
          testID="interview-weight-input"
          accessibilityLabel={t('ninoInterview.weight.inputLabel')}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          placeholder={t('ninoInterview.weight.inputPlaceholder')}
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        <Button
          testID="interview-weight-submit"
          title={t('ninoInterview.weight.inputSubmit')}
          disabled={parsed === null}
          onPress={submit}
        />
        <Text className="text-center text-sm text-ink-soft">
          {t('ninoInterview.weight.orPickBand')}
        </Text>
        <ChoiceList
          testIDPrefix="interview-weight"
          options={WEIGHT_BANDS.map((band) => ({
            id: band,
            label: t(`ninoInterview.weight.options.${scale}.${band}`),
          }))}
          onSelect={onSelect}
          selected={selected}
        />
      </View>
    </StepShell>
  );
}
