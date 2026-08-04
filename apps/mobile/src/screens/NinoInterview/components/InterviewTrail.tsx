import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { cn } from '@/lib/cn';

export interface InterviewTrailProps {
  /** Quantas PERGUNTAS esta entrevista tem. O plano não entra: ele é o destino. */
  total: number;
  /** Em qual pergunta o tutor está, base 0. */
  current: number;
  testID?: string;
}

// Percorrido e atual dividem a MESMA cor de propósito. Marcar o passo pulado de outro jeito
// (oco, apagado, riscado) transformaria pular numa lacuna visível — e pular é um direito nesta
// entrevista, não uma dívida (ADR 0007 regra 1). O trilho registra ONDE o tutor está, nunca o
// que ele deixou de responder.
function dotClasses(position: number, current: number): string {
  if (position === current) return 'w-[18px] bg-accent';
  if (position < current) return 'w-[6px] bg-accent';
  return 'w-[6px] bg-border';
}

/**
 * O trilho da conversa — a orientação que a entrevista não tinha (TODO aberto do #346).
 *
 * **Não é um stepper, e a diferença é de tom, não de estilo.** Um "3 de 7" põe um contrato na
 * tela: existe uma quantidade de perguntas devidas, e cada tela é uma parcela. Isso é o que faz
 * um formulário parecer formulário, e a spec-06 §9.5 desenha esta peça como o oposto — uma
 * conversa conduzida pelo Nino. O trilho responde só "onde eu estou", com um traço que anda:
 * sem número, sem fração, sem "faltam N", sem marca de acerto.
 *
 * A ADR 0002 matou o stepper no caminho do HOOK, que é outro contexto (lá o custo era fricção
 * antes do valor). Aqui, depois do valor entregue, a falta de qualquer orientação tinha o custo
 * inverso: uma sequência de perguntas sem fim visível parece infinita, e quem não vê o fim
 * desiste no meio.
 *
 * **O número existe, e mora na acessibilidade.** `accessibilityValue` entrega posição e total ao
 * VoiceOver porque quem navega sem enxergar o trilho não tem outra fonte de orientação. Onde o
 * número pressiona (o visual, que todo mundo vê o tempo todo) ele não aparece; onde ele é a
 * única afordância possível, aparece.
 */
export function InterviewTrail({
  total,
  current,
  testID = 'interview-trail',
}: InterviewTrailProps) {
  const { t } = useTranslation();
  // Uma pergunta só não tem trilha: dois pontos numa linha não orientam ninguém, e a régua
  // apareceria justamente na entrevista mais curta, onde ela é puro ruído.
  if (total <= 1) return null;

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={t('ninoInterview.trail.label')}
      accessibilityValue={{ min: 1, max: total, now: Math.min(current + 1, total) }}
      className="flex-row items-center justify-center gap-2 py-2"
    >
      {Array.from({ length: total }, (_, position) => (
        <View
          key={position}
          testID={`${testID}-dot-${position}`}
          className={cn('h-[6px] rounded-full', dotClasses(position, current))}
        />
      ))}
    </View>
  );
}
