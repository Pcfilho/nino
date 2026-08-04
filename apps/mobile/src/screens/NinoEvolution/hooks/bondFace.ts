import type { DailyDigestItem, NinoExpression } from '@nino/shared';

import { calendarDaysBetween, startOfLocalDay } from '@/screens/DailyDigest/hooks/localDate';

/**
 * Atraso a partir do qual uma dose passa a preocupar o Nino (spec-08 §1). É gatilho OBJETIVO e
 * pet-cêntrico: o relógio da dose, nunca o tempo que o tutor passou fora do app.
 */
const LATE_DOSE_MS = 2 * 60 * 60 * 1000;

/** Janela noturna local da spec-08 §1 (22h-6h). */
const NIGHT_STARTS_AT = 22;
const NIGHT_ENDS_AT = 6;

/**
 * A vacina só preocupa dentro dos 7 dias da spec-08 §1, e este número NÃO é o do digest: lá o
 * `due_soon` sai do `reminderDaysBefore` de cada registro, que o tutor pode ter posto em 30 ou 60
 * dias. Herdar aquele limiar deixaria o Nino de cara preocupada por dois meses seguidos, que é
 * exatamente a saliência sem gravidade que a ADR 0007 proíbe.
 */
const CONCERN_VACCINE_DAYS = 7;

/**
 * O FATO que deixa o Nino preocupado. Não é copy: é o dado cru, e quem escreve a frase é o card
 * — é lá que a regra 2 da ADR 0007 é cobrada (fato dirigido ao pet, nunca julgamento do tutor).
 */
export type BondConcern =
  | { kind: 'dose'; time: string }
  | { kind: 'vaccine'; name: string; days: number };

/**
 * Uma definição só de "dose atrasada", consumida pelo card do vínculo E pelo item do digest. Se
 * cada superfície tivesse a sua, o chip do item e a cara do Nino discordariam sobre o mesmo
 * relógio — e o tutor veria um alerta sem entender de onde veio.
 */
export function isDoseLate(scheduledAt: string, now: Date): boolean {
  return now.getTime() - new Date(scheduledAt).getTime() > LATE_DOSE_MS;
}

export function isNightWindow(now: Date): boolean {
  const hour = now.getHours();
  return hour >= NIGHT_STARTS_AT || hour < NIGHT_ENDS_AT;
}

function timeLabel(at: Date): string {
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/**
 * Traduz os itens do digest de hoje no gatilho de `concerned` (spec-08 §1): dose pendente há
 * mais de 2h OU vacina vencendo. Peso fora da curva também está na spec, mas depende de um
 * benchmark que o contrato ainda não devolve — fica de fora em vez de virar heurística inventada.
 *
 * Dose vence vacina quando as duas existem: o remédio é de HOJE, a vacina tem dias.
 */
export function bondConcernFrom(
  items: DailyDigestItem[] | undefined,
  now: Date
): BondConcern | null {
  let vaccine: BondConcern | null = null;
  for (const item of items ?? []) {
    if (item.kind === 'medication') {
      if (isDoseLate(item.scheduledAt, now))
        return { kind: 'dose', time: timeLabel(new Date(item.scheduledAt)) };
      continue;
    }
    if (item.kind === 'immunization' && !vaccine) {
      // Negativo = já venceu, e aí a preocupação é maior, não menor: o teto vale só para o
      // futuro.
      const days = calendarDaysBetween(now, startOfLocalDay(item.nextDueAt));
      if (days <= CONCERN_VACCINE_DAYS) vaccine = { kind: 'vaccine', name: item.name, days };
    }
  }
  return vaccine;
}

/**
 * A precedência de exibição da spec-08 §1: `celebrating` > `concerned` > `happy` > `sleeping` >
 * `resting`. Uma expressão por vez.
 *
 * `paused` NÃO entra aqui de propósito: ele é estado de EVOLUÇÃO, não de expressão — coexiste
 * com qualquer face e aparece como texto no card (ADR 0007 regra 1: falha do tutor pausa, nunca
 * regride e nunca vira cara triste).
 *
 * Os dois gatilhos que o backend ainda não computa (spec-08 §1 é issue de lógica própria)
 * entram por aqui: `concerned` vem do digest de hoje e `sleeping` do relógio LOCAL, que o
 * servidor não conhece. Quando o backend passar a mandá-los, os dois `||` abaixo continuam
 * corretos — daí eles serem lidos como fonte adicional, e não substituídos por ela.
 */
export function resolveBondExpression({
  expression,
  concerned,
  night,
}: {
  expression: NinoExpression;
  concerned: boolean;
  night: boolean;
}): NinoExpression {
  if (expression === 'celebrating') return 'celebrating';
  if (concerned || expression === 'concerned') return 'concerned';
  if (expression === 'happy') return 'happy';
  if (night || expression === 'sleeping') return 'sleeping';
  return 'resting';
}
