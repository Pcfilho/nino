import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ChoiceList } from '@/components/ui';

import { AGE_BANDS, type AgeBand } from '../../carePlan';
import { StepShell } from '../StepShell';

export interface AgeStepProps {
  petName: string;
  onSelect: (band: AgeBand) => void;
  onSkip: () => void;
  onBack?: () => void;
  selected?: AgeBand | null;
  slot?: ReactNode;
}

export function AgeStep({ petName, onSelect, onSkip, onBack, selected, slot }: AgeStepProps) {
  const { t } = useTranslation();
  return (
    <StepShell
      testID="interview-age"
      message={t('ninoInterview.age.question', { name: petName })}
      onSkip={onSkip}
      onBack={onBack}
    >
      {slot}
      <ChoiceList
        testIDPrefix="interview-age"
        options={AGE_BANDS.map((band) => ({
          id: band,
          label: t(`ninoInterview.age.options.${band}.label`),
          hint: t(`ninoInterview.age.options.${band}.hint`),
        }))}
        onSelect={onSelect}
        selected={selected}
      />
    </StepShell>
  );
}
