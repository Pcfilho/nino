import { useTranslation } from 'react-i18next';

import { ChoiceList } from '@/components/ui';

import { VACCINE_STATUSES, type VaccineStatus } from '../../carePlan';
import { StepShell } from '../StepShell';

export interface VaccineStepProps {
  petName: string;
  onSelect: (status: VaccineStatus) => void;
  onSkip: () => void;
  onBack?: () => void;
  selected?: VaccineStatus | null;
}

export function VaccineStep({ petName, onSelect, onSkip, onBack, selected }: VaccineStepProps) {
  const { t } = useTranslation();
  return (
    <StepShell
      testID="interview-vaccines"
      message={t('ninoInterview.vaccines.question', { name: petName })}
      onSkip={onSkip}
      onBack={onBack}
    >
      <ChoiceList
        testIDPrefix="interview-vaccines"
        options={VACCINE_STATUSES.map((status) => ({
          id: status,
          label: t(`ninoInterview.vaccines.options.${status}`),
        }))}
        onSelect={onSelect}
        selected={selected}
      />
    </StepShell>
  );
}
