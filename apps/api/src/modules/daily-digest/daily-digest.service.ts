import { Injectable } from '@nestjs/common';
import {
  immunizationStatusAt,
  type DailyDigest,
  type DailyDigestItem,
} from '@nino/shared';

import { ImmunizationsService } from '../immunizations/immunizations.service';
import { MedicationsService } from '../medications/medications.service';
import { WeightsService } from '../weights/weights.service';

@Injectable()
export class DailyDigestService {
  constructor(
    private readonly medications: MedicationsService,
    private readonly immunizations: ImmunizationsService,
    private readonly weights: WeightsService
  ) {}

  async get(
    petId: string,
    userId: string,
    date: string,
    timezoneOffsetMinutes: number
  ): Promise<DailyDigest | null> {
    const [doses, medications, immunizations, weights] = await Promise.all([
      this.medications.agenda(petId, userId, date, timezoneOffsetMinutes),
      this.medications.list(petId, userId),
      this.immunizations.list(petId, userId),
      this.weights.list(petId, userId),
    ]);
    if (!doses || !medications || !immunizations || !weights) return null;

    const items: DailyDigestItem[] = doses
      .filter((dose) => dose.status === 'pending')
      .map((dose) => ({
        id: `medication:${dose.medicationId}:${dose.scheduledAt}`,
        kind: 'medication',
        medicationId: dose.medicationId,
        medicationName: dose.medicationName,
        dosage: dose.dosage,
        scheduledAt: dose.scheduledAt,
      }));

    const digestDate = new Date(`${date}T12:00:00.000Z`);
    for (const immunization of immunizations) {
      const status = immunizationStatusAt(
        immunization.nextDueAt,
        immunization.reminderDaysBefore,
        digestDate
      );
      if (!immunization.nextDueAt || status === 'up_to_date') continue;
      items.push({
        id: `immunization:${immunization.id}`,
        kind: 'immunization',
        immunizationId: immunization.id,
        name: immunization.name,
        nextDueAt: immunization.nextDueAt,
        status,
      });
    }

    const latestWeight = [...weights].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))[0];
    const weekStart = new Date(`${date}T00:00:00.000Z`);
    weekStart.setUTCDate(weekStart.getUTCDate() - 6);
    const hasHealthData = medications.length > 0 || immunizations.length > 0 || weights.length > 0;
    if (
      hasHealthData &&
      (!latestWeight || latestWeight.measuredAt < weekStart.toISOString().slice(0, 10))
    ) {
      items.push({
        id: 'weight:weekly',
        kind: 'weight',
        lastMeasuredAt: latestWeight?.measuredAt ?? null,
      });
    }

    return {
      petId,
      date,
      state: !hasHealthData ? 'empty' : items.length > 0 ? 'pending' : 'complete',
      items,
    };
  }
}
