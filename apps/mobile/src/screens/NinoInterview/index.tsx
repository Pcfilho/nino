import { router } from 'expo-router';
import { useCallback } from 'react';

import { Screen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

import type { CarePlanItemId } from './carePlan';
import { CurrentStep, InterviewTrail } from './components';
import { useInterviewFlow, useInterviewOutcome } from './hooks';

const HOME_ROUTE = '/daily-digest';

const VACCINATION_WALLET_ROUTE = '/vaccinations';

export function NinoInterviewScreen() {
  const flow = useInterviewFlow();
  const outcome = useInterviewOutcome({
    step: flow.step,
    answers: flow.answers,
    speciesAnswered: flow.speciesAnswered,
  });

  const openCarePlanItem = useCallback((id: CarePlanItemId) => {
    if (id !== 'vaccine') return;
    trackWithSession('nino_interview_plan_action', { item: id });
    router.push(VACCINATION_WALLET_ROUTE);
  }, []);

  const finish = useCallback(() => {
    outcome.trackCompletion();
    router.replace(HOME_ROUTE);
  }, [outcome]);

  return (
    <Screen
      variant="stage"
      testID="nino-interview-screen"
      className="gap-0 px-6 pb-4 pt-2"
    >
      {flow.step === 'plan' ? null : (
        <InterviewTrail total={flow.questionCount} current={flow.questionIndex} />
      )}
      <CurrentStep flow={flow} onFinish={finish} onOpenCarePlanItem={openCarePlanItem} />
    </Screen>
  );
}
