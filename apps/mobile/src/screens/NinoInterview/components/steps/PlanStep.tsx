import { DRPET_DISCLAIMER } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Text } from '@/components/ui';

import {
  buildCarePlan,
  type CarePlanItemId,
  formatWeightKg,
  type InterviewAnswers,
  weightBandLabelKey,
} from '../../carePlan';
import { CarePlanCard } from '../CarePlanCard';
import { StepShell } from '../StepShell';

export interface PlanStepProps {
  petName: string;
  answers: InterviewAnswers;
  onFinish: () => void;
  /** Abre o destino real do item (a carteira de vacinação, hoje). Quem navega é a tela. */
  onAction?: (id: CarePlanItemId) => void;
}

/** O fecho: cada pergunta respondida vira uma linha visível aqui (spec-06 §10.2). */
export function PlanStep({ petName, answers, onFinish, onAction }: PlanStepProps) {
  const { t, i18n } = useTranslation();
  const items = buildCarePlan(answers);
  const echo = [answers.traits.breed, answers.traits.color, answers.traits.coat]
    .filter((value): value is string => Boolean(value))
    .join(' · ');
  // O rótulo entra como veio ("Até 10 kg", "Mais de 45 kg"): a copy do plano agora é "Peso do
  // Bidu: {{band}}.", que lê bem com as quatro faixas — a versão anterior ("está na faixa
  // {{band}}") só lia bem com as duas do meio.
  const params = {
    name: petName,
    band: answers.weightBand ? t(weightBandLabelKey(answers.species, answers.weightBand)) : '',
    weight: answers.weightKg !== null ? formatWeightKg(answers.weightKg, i18n.language) : '',
  };

  return (
    <StepShell
      testID="interview-plan"
      expression="celebrating"
      message={t('ninoInterview.plan.intro', { name: petName })}
    >
      <View className="gap-3">
        {echo ? (
          <Text className="text-center text-sm text-ink-soft" testID="care-plan-echo">
            {echo}
          </Text>
        ) : null}
        {items.map((item) => (
          <CarePlanCard key={item.id} item={item} params={params} onAction={onAction} />
        ))}
        {/* Disclaimer CFMV CANÔNICO, não uma frase nova: é a mesma constante do contrato que o
            Dr. Pet renderiza (`DrPetDisclaimer.tsx`). Dois disclaimers regulatórios diferentes no
            mesmo app é exatamente a deriva que a regra existe pra impedir — por isso vem do
            `@nino/shared` e não do `t()`. */}
        <Text className="mt-1 text-center text-xs text-sage-ink" testID="care-plan-disclaimer">
          {DRPET_DISCLAIMER}
        </Text>
        <Button
          testID="interview-plan-finish"
          title={t('ninoInterview.plan.cta', { name: petName })}
          onPress={onFinish}
        />
      </View>
    </StepShell>
  );
}
