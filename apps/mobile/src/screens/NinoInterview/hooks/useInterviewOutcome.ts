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
  /**
   * O `nino_interview_completed`, com o que foi respondido e se o PATCH chegou a sair. Separado
   * da navegação de propósito: para onde o funil aterrissa é decisão da TELA (é lá que o
   * `HOME_ROUTE` fica visível e auditável), não deste hook.
   */
  trackCompletion: () => void;
}

/**
 * O que acontece quando o plano aparece: persistir uma vez e instrumentar.
 *
 * O POST sai uma vez só, quando o plano aparece: a entrevista inteira já foi respondida e o
 * usuário não paga latência nenhuma no meio das perguntas.
 *
 * `persist` devolve se conseguiu despachar — e a trava só fecha quando ele conseguiu. Sem
 * isso, um `usePetProfile` ainda carregando (ou que falhou sem cache) faria a entrevista
 * inteira ser descartada em silêncio, justo na conta que tem segundos de vida.
 */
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
