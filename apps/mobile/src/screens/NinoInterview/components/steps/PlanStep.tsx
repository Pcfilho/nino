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
  onAction?: (id: CarePlanItemId) => void;
}

export function PlanStep({ petName, answers, onFinish, onAction }: PlanStepProps) {
  const { t, i18n } = useTranslation();
  const items = buildCarePlan(answers);
  const echo = [answers.traits.breed, answers.traits.color, answers.traits.coat]
    .filter((value): value is string => Boolean(value))
    .join(' · ');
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
