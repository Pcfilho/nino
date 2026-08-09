import type { Immunization, Medication } from '@nino/shared';
import { medicationTimesForDate } from '@nino/shared';
import { useMemo } from 'react';

import { useImmunizations } from '@/hooks/queries/useImmunizations';
import { useMedications } from '@/hooks/queries/useMedications';

import { localDate, startOfLocalDay } from './localDate';

const HORIZON_DAYS = 60;

export type NextCare =
  | { kind: 'medication'; name: string; at: Date }
  | { kind: 'immunization'; name: string; at: Date };

export function nextCareFrom(
  medications: Medication[] | undefined,
  immunizations: Immunization[] | undefined,
  now: Date
): NextCare | null {
  const candidates: NextCare[] = [];
  const timezoneOffsetMinutes = now.getTimezoneOffset();

  for (const medication of medications ?? []) {
    for (let day = 0; day <= HORIZON_DAYS; day += 1) {
      const date = new Date(now);
      date.setDate(date.getDate() + day);
      const next = medicationTimesForDate(medication, localDate(date), timezoneOffsetMinutes)
        .map((iso) => new Date(iso))
        .find((at) => at.getTime() > now.getTime());
      if (next) {
        candidates.push({ kind: 'medication', name: medication.name, at: next });
        break;
      }
    }
  }

  const today = localDate(now);
  for (const immunization of immunizations ?? []) {
    if (!immunization.nextDueAt || immunization.nextDueAt <= today) continue;
    candidates.push({
      kind: 'immunization',
      name: immunization.name,
      at: startOfLocalDay(immunization.nextDueAt),
    });
  }

  return candidates.sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null;
}

export function useNextCare(petId: string): NextCare | null {
  const medications = useMedications(petId);
  const immunizations = useImmunizations(petId);
  const medicationRows = medications.data;
  const immunizationRows = immunizations.data;
  return useMemo(
    () => nextCareFrom(medicationRows, immunizationRows, new Date()),
    [medicationRows, immunizationRows]
  );
}
