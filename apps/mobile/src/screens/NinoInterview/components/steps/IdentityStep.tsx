import type { Species } from '@nino/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ChoiceList, Text, TraitChip } from '@/components/ui';

import type { ConfirmedTraits } from '../../carePlan';
import type { IdentityTrait, TraitId } from '../../identityTraits';
import { StepShell } from '../StepShell';

export interface IdentityConfirmStepProps {
  petName: string;
  traits: readonly IdentityTrait[];
  onConfirm: (kept: ConfirmedTraits) => void;
  onSkip: () => void;
  onBack?: () => void;
}

/**
 * A abertura: o Nino DEVOLVE o que já sabe em vez de pedir de novo (spec-06 §9.5). Confirmação
 * por toque; a ficha errada sai com um toque nela.
 */
export function IdentityConfirmStep({
  petName,
  traits,
  onConfirm,
  onSkip,
  onBack,
}: IdentityConfirmStepProps) {
  const { t } = useTranslation();
  const [dropped, setDropped] = useState<readonly TraitId[]>([]);

  function label(trait: IdentityTrait): string {
    return trait.labelKey ? t(trait.labelKey) : trait.value;
  }

  function toggle(id: TraitId) {
    setDropped((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  }

  function confirm() {
    const kept = traits.filter((trait) => !dropped.includes(trait.id));
    onConfirm({
      breed: kept.find((trait) => trait.id === 'breed')?.value ?? null,
      color: kept.find((trait) => trait.id === 'color')?.value ?? null,
      coat: (() => {
        const coat = kept.find((trait) => trait.id === 'coat');
        return coat ? label(coat) : null;
      })(),
    });
  }

  return (
    <StepShell
      testID="interview-identity"
      expression="duvida"
      message={t('ninoInterview.identity.confirm', { name: petName })}
      onSkip={onSkip}
      onBack={onBack}
    >
      <View className="gap-5">
        {/* As fichas e a dica que explica o toque são UM bloco: separá-las com o gap de bloco
            faria a dica parecer legenda da tela, e não daquelas pílulas. */}
        <View className="gap-2">
          <View className="flex-row flex-wrap gap-2">
            {traits.map((trait) => (
              <TraitChip
                key={trait.id}
                testID={`interview-trait-${trait.id}`}
                label={label(trait)}
                kept={!dropped.includes(trait.id)}
                onToggle={() => toggle(trait.id)}
              />
            ))}
          </View>
          <Text className="text-sm text-ink-soft">{t('ninoInterview.identity.hint')}</Text>
        </View>
        <Button
          testID="interview-identity-confirm"
          title={t('ninoInterview.identity.cta')}
          onPress={confirm}
        />
      </View>
    </StepShell>
  );
}

export interface IdentityAskStepProps {
  petName: string;
  onSelect: (species: Species) => void;
  onSkip: () => void;
  onBack?: () => void;
  selected?: Species | null;
}

/** Degradação prevista: sem identidade da vision, o Nino PERGUNTA em vez de confirmar. */
export function IdentityAskStep({
  petName,
  onSelect,
  onSkip,
  onBack,
  selected,
}: IdentityAskStepProps) {
  const { t } = useTranslation();
  return (
    <StepShell
      testID="interview-identity"
      expression="duvida"
      message={t('ninoInterview.identity.ask', { name: petName })}
      onSkip={onSkip}
      onBack={onBack}
    >
      <ChoiceList
        testIDPrefix="interview-species"
        options={[
          { id: 'dog' as Species, label: t('ninoInterview.identity.species.dog') },
          { id: 'cat' as Species, label: t('ninoInterview.identity.species.cat') },
        ]}
        onSelect={onSelect}
        selected={selected}
      />
    </StepShell>
  );
}
