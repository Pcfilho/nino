import { useCallback, useEffect, useRef } from 'react';

import { trackWithSession } from '@/lib/analytics';

import { answeredCount, type InterviewAnswers } from '../carePlan';
import type { InterviewStep } from './useInterviewFlow';
import { useInterviewPersistence } from './useInterviewPersistence';

export interface InterviewOutcomeInput {
  step: InterviewStep;
  answers: InterviewAnswers;
  speciesAnswered: boolean;
}

export interface InterviewOutcome {
  trackCompletion: () => void;
}

export function useInterviewOutcome({
  step,
  answers,
  speciesAnswered,
}: InterviewOutcomeInput): InterviewOutcome {
  const persist = useInterviewPersistence();
  const persistedRef = useRef(false);
  const planTrackedRef = useRef(false);

  useEffect(() => {
    if (step !== 'plan') return;
    if (!planTrackedRef.current) {
      planTrackedRef.current = true;
      trackWithSession('nino_interview_plan_viewed', {
        answered: answeredCount(answers, speciesAnswered),
      });
    }
    if (persistedRef.current) return;
    if (persist(answers)) {
      persistedRef.current = true;
    } else {
      trackWithSession('nino_interview_persist_deferred');
    }
  }, [answers, persist, speciesAnswered, step]);

  const trackCompletion = useCallback(() => {
    trackWithSession('nino_interview_completed', {
      answered: answeredCount(answers, speciesAnswered),
      persisted: persistedRef.current,
    });
  }, [answers, speciesAnswered]);

  return { trackCompletion };
}
