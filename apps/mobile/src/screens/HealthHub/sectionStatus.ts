import type {
  DietPlan,
  Immunization,
  MedicalRecord,
  Medication,
  MedicationDose,
  WeightEntry,
} from '@nino/shared';

import type { StatusChipStatus } from '@/components/ui';

export interface SectionStatus {
  status: StatusChipStatus;
  label: string;
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

const DAY_MS = 86_400_000;

function civilDaysFromToday(isoDate: string, now: Date): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const target = new Date(`${isoDate}T00:00:00.000Z`).getTime();
  return Math.round((target - today) / DAY_MS);
}

function formatTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatMonthYear(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00.000Z`).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function vaccinationsStatus(
  t: Translate,
  rows: Immunization[],
  now = new Date()
): SectionStatus {
  if (rows.length === 0) {
    return { status: 'not_registered', label: t('health.status.vaccinations.empty') };
  }

  const overdue = rows.find((row) => row.status === 'overdue');
  if (overdue) {
    return {
      status: 'overdue',
      label: t('health.status.vaccinations.overdue', { name: overdue.name }),
    };
  }

  const [next] = rows
    .flatMap((row) =>
      row.status === 'due_soon' && row.nextDueAt
        ? [{ name: row.name, nextDueAt: row.nextDueAt }]
        : []
    )
    .sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));
  if (next) {
    const days = civilDaysFromToday(next.nextDueAt, now);
    return {
      status: 'due_soon',
      label:
        days <= 0
          ? t('health.status.vaccinations.dueToday', { name: next.name })
          : t('health.status.vaccinations.dueSoon', { name: next.name, count: days }),
    };
  }

  return {
    status: 'up_to_date',
    label: t('health.status.vaccinations.upToDate', { count: rows.length }),
  };
}

export function medicationsStatus(
  t: Translate,
  { medications, doses }: { medications: Medication[]; doses: MedicationDose[] },
  now = new Date()
): SectionStatus {
  const active = medications.filter((row) => row.active);
  if (active.length === 0) {
    return { status: 'not_registered', label: t('health.status.medications.empty') };
  }

  const pending = doses
    .filter((dose) => dose.status === 'pending')
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  const waiting = pending.find((dose) => new Date(dose.scheduledAt) <= now);
  if (waiting) {
    return {
      status: 'due_soon',
      label: t('health.status.medications.waiting', { time: formatTime(waiting.scheduledAt) }),
    };
  }

  const upcoming = pending.find((dose) => new Date(dose.scheduledAt) > now);
  if (upcoming) {
    return {
      status: 'up_to_date',
      label: t('health.status.medications.next', {
        count: active.length,
        time: formatTime(upcoming.scheduledAt),
      }),
    };
  }

  if (doses.length > 0 && doses.every((dose) => dose.status === 'given')) {
    return { status: 'up_to_date', label: t('health.status.medications.allDone') };
  }

  return {
    status: 'up_to_date',
    label: t('health.status.medications.active', { count: active.length }),
  };
}

export function weightsStatus(t: Translate, rows: WeightEntry[], now = new Date()): SectionStatus {
  if (rows.length === 0) {
    return { status: 'not_registered', label: t('health.status.weights.empty') };
  }

  const latest = [...rows].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt)).at(-1)!;
  const days = -civilDaysFromToday(latest.measuredAt, now);
  return {
    status: 'not_registered',
    label:
      days <= 0
        ? t('health.status.weights.latestToday', { weight: latest.weightKg })
        : t('health.status.weights.latest', { weight: latest.weightKg, count: days }),
  };
}

export function dietsStatus(t: Translate, rows: DietPlan[], petName: string): SectionStatus {
  const active = rows.filter((row) => row.active);
  const first = active.at(0);
  if (!first) {
    return { status: 'not_registered', label: t('health.status.diets.empty', { name: petName }) };
  }
  return {
    status: 'up_to_date',
    label: t('health.status.diets.active', { count: first.mealsPerDay }),
  };
}

export function medicalHistoryStatus(t: Translate, rows: MedicalRecord[]): SectionStatus {
  if (rows.length === 0) {
    return { status: 'not_registered', label: t('health.status.medicalHistory.empty') };
  }
  const latest = [...rows].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).at(-1)!;
  return {
    status: 'not_registered',
    label: t('health.status.medicalHistory.latest', { date: formatMonthYear(latest.occurredAt) }),
  };
}
