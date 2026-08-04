import { router } from 'expo-router';
import { useCallback } from 'react';

import { Screen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

import type { CarePlanItemId } from './carePlan';
import { CurrentStep, InterviewTrail } from './components';
import { useInterviewFlow, useInterviewOutcome } from './hooks';

/** A casa. O funil termina aqui, com ou sem respostas. */
const HOME_ROUTE = '/daily-digest';

/** A carteira de vacinação, que já existe. É o destino real do item de vacina do plano. */
const VACCINATION_WALLET_ROUTE = '/vaccinations';

/**
 * Entrevista do Nino (#346) — o que roda DEPOIS do signup, no lugar do formulário de 8 campos
 * de `/pet-profile` (que continua existindo: é a recuperação do seed em `capture.tsx`).
 *
 * Ordem (spec-06 §9.1, linhas 10 e 11): confirma o que a vision viu → idade → peso →
 * "vacinas em dia?" → plano de cuidado → casa.
 *
 * A tela é só o palco: `useInterviewFlow` conduz a conversa, `useInterviewOutcome` fecha a conta
 * (persistir + instrumentar) e `CurrentStep` monta a pergunta da vez. O que fica AQUI é o que é
 * decisão desta tela: onde o funil aterrissa (`HOME_ROUTE`) e para onde o plano abre porta.
 */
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
    // `stage` (`padroes-de-tela.md` §3): a entrevista é funil, balde 4 — sem tabs, sem header
    // nativo, com a luz quente de tela inteira. `p-0` porque o padding vertical é do passo (o
    // `StepShell` rola por dentro), não do shell: com os dois, a rolagem começaria 24pt abaixo da
    // borda e o conteúdo seria cortado antes dela.
    <Screen
      variant="stage"
      testID="nino-interview-screen"
      className="gap-0 px-6 pb-4 pt-2"
    >
      {/* O trilho some no plano: ele orienta durante as PERGUNTAS, e o plano é a chegada. Uma
          régua cheia sobre a devolutiva a transformaria no fim de um formulário. */}
      {flow.step === 'plan' ? null : (
        <InterviewTrail total={flow.questionCount} current={flow.questionIndex} />
      )}
      <CurrentStep flow={flow} onFinish={finish} onOpenCarePlanItem={openCarePlanItem} />
    </Screen>
  );
}
