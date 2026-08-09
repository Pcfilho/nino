import type { DailyDigestItem, NinoExpression } from '@nino/shared';

import { calendarDaysBetween, startOfLocalDay } from '@/screens/DailyDigest/hooks/localDate';

const LATE_DOSE_MS = 2 * 60 * 60 * 1000;

const NIGHT_STARTS_AT = 22;
const NIGHT_ENDS_AT = 6;

const CONCERN_VACCINE_DAYS = 7;

export type BondConcern =
  | { kind: 'dose'; time: string }
  | { kind: 'vaccine'; name: string; days: number };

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
      const days = calendarDaysBetween(now, startOfLocalDay(item.nextDueAt));
      if (days <= CONCERN_VACCINE_DAYS) vaccine = { kind: 'vaccine', name: item.name, days };
    }
  }
  return vaccine;
}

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
