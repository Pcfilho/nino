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

/**
 * O passo da vez. Existe para que a tela não seja uma escada de seis ternários: aqui a conversa
 * é uma tabela de casos, e a tela volta a ser o palco (shell + trilho + este switch).
 *
 * Nenhuma decisão mora aqui — quem sabe qual passo vem, o que sobrevive a um skip e o que a
 * resposta faz é o `useInterviewFlow`. Este componente só liga cada caso ao seu passo.
 */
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
          // TODO(#348): com uma curiosidade por raça, o slot aparece uma vez só — logo depois
          // da confirmação da identidade, que é a resposta que o alimenta. Quando a curadoria
          // do Paulo tiver mais de uma por raça, dá pra distribuir uma por passo.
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
            // Mutuamente exclusivo com o número (decisão do Paulo): tocar a faixa depois de
            // ter digitado um valor substitui um pelo outro, nunca acumula os dois.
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
