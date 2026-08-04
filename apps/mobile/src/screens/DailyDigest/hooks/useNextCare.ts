import type { Immunization, Medication } from '@nino/shared';
import { medicationTimesForDate } from '@nino/shared';
import { useMemo } from 'react';

import { useImmunizations } from '@/hooks/queries/useImmunizations';
import { useMedications } from '@/hooks/queries/useMedications';

import { localDate, startOfLocalDay } from './localDate';

/**
 * Quanto o card "Próximo cuidado" enxerga adiante (spec-11 §5: UM card, o mais próximo no
 * tempo). Sem horizonte, um tratamento contínuo faria o laço varrer o calendário inteiro; com
 * 60 dias, uma vacina anual ainda aparece (ela vem por `nextDueAt`, não por varredura).
 */
const HORIZON_DAYS = 60;

export type NextCare =
  | { kind: 'medication'; name: string; at: Date }
  | { kind: 'immunization'; name: string; at: Date };

/**
 * O item futuro mais próximo entre dose agendada e vacina a vencer (spec-11 §5).
 *
 * É INFORMAÇÃO, não tarefa: quem chega aqui está no estado all-done, onde por definição não há
 * pendência hoje. Se houvesse urgência, o digest teria devolvido `pending` e o Nino estaria em
 * `concerned` — a precedência da spec-08 já teria vencido antes desta função ser chamada.
 */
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
    // Comparação por STRING de data (não por Date): `nextDueAt` é dia puro, e a única pergunta
    // aqui é "cai depois de hoje?". Converter para instante antes de comparar reintroduziria o
    // deslocamento de fuso que `startOfLocalDay` existe para evitar.
    if (!immunization.nextDueAt || immunization.nextDueAt <= today) continue;
    candidates.push({
      kind: 'immunization',
      name: immunization.name,
      at: startOfLocalDay(immunization.nextDueAt),
    });
  }

  return candidates.sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null;
}

/**
 * `petId` vazio desliga as duas queries (elas já são `enabled: Boolean(userId && petId)`) — é
 * assim que a tela evita pagar duas requisições nos estados em que o card não existe.
 */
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
