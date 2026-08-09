import type { AgeBand, CarePlanItemId, VaccineStatus, WeightBand } from '../carePlan';
import type { InterviewFlow } from '../hooks';
import { BreedCuriosity } from './BreedCuriosity';
import {
  AgeStep,
  IdentityAskStep,
  IdentityConfirmStep,
  NameStep,
  PlanStep,
  VaccineStep,
  WeightStep,
} from './steps';

export interface CurrentStepProps {
  flow: InterviewFlow;
  onFinish: () => void;
  onOpenCarePlanItem: (id: CarePlanItemId) => void;
}

export function CurrentStep({ flow, onFinish, onOpenCarePlanItem }: CurrentStepProps) {
  switch (flow.step) {
    case 'name':
      return (
        <NameStep
          initialName={flow.answers.name ?? ''}
          onSkip={() => flow.skip('name')}
          onSubmit={flow.submitName}
        />
      );

    case 'identity':
      return flow.identityMode === 'confirm' ? (
        <IdentityConfirmStep
          petName={flow.displayName}
          traits={flow.traits}
          onSkip={() => flow.skip('identity')}
          onBack={flow.goBack}
          onConfirm={flow.confirmIdentity}
        />
      ) : (
        <IdentityAskStep
          petName={flow.displayName}
          onSkip={() => flow.skip('identity')}
          onBack={flow.goBack}
          selected={flow.answers.species}
          onSelect={flow.selectSpecies}
        />
      );

    case 'age':
      return (
        <AgeStep
          petName={flow.displayName}
          onSkip={() => flow.skip('age')}
          onBack={flow.goBack}
          selected={flow.answers.ageBand}
          onSelect={(ageBand: AgeBand) => flow.answer({ ageBand }, { step: 'age', value: ageBand })}
          slot={<BreedCuriosity breed={flow.curiosityBreed} species={flow.answers.species} />}
        />
      );

    case 'weight':
      return (
        <WeightStep
          petName={flow.displayName}
          species={flow.answers.species}
          onSkip={() => flow.skip('weight')}
          onBack={flow.goBack}
          selected={flow.answers.weightBand}
          selectedWeightKg={flow.answers.weightKg}
          onSelect={(weightBand: WeightBand) =>
            flow.answer({ weightBand, weightKg: null }, { step: 'weight', value: weightBand })
          }
          onSubmitWeight={(weightKg: number) =>
            flow.answer({ weightKg, weightBand: null }, { step: 'weight', value: String(weightKg) })
          }
        />
      );

    case 'vaccines':
      return (
        <VaccineStep
          petName={flow.displayName}
          onSkip={() => flow.skip('vaccines')}
          onBack={flow.goBack}
          selected={flow.answers.vaccineStatus}
          onSelect={(vaccineStatus: VaccineStatus) =>
            flow.answer({ vaccineStatus }, { step: 'vaccines', value: vaccineStatus })
          }
        />
      );

    case 'plan':
      return (
        <PlanStep
          petName={flow.displayName}
          answers={flow.answers}
          onFinish={onFinish}
          onAction={onOpenCarePlanItem}
        />
      );
  }
}
