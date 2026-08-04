import { Inject, Injectable } from '@nestjs/common';
import { NINO_CARE_TYPES, type NinoCareType, type NinoEvolution } from '@nino/shared';

import { PetsService } from '../pets/pets.service';
import {
  NINO_EVOLUTION_REPOSITORY,
  type NinoEvolutionRepositoryPort,
} from './nino-evolution.repository.port';

export const NINO_EVOLUTION_CLOCK = Symbol('NINO_EVOLUTION_CLOCK');
const DAILY_CARE_CAP = 3;
const MILESTONES = [1, 7, 21, 50] as const;
const PAUSE_AFTER_DAYS = 7;

type CareEvent = { type: NinoCareType; occurredAt: Date };

export function deriveNinoEvolution(petId: string, events: CareEvent[], now: Date): NinoEvolution {
  const dailyCredits = new Map<string, number>();
  const credited = events.filter((event) => {
    const date = event.occurredAt.toISOString().slice(0, 10);
    const credits = dailyCredits.get(date) ?? 0;
    if (credits >= DAILY_CARE_CAP) return false;
    dailyCredits.set(date, credits + 1);
    return true;
  });
  const latest = credited.at(-1) ?? null;
  const careCount = credited.length;
  const milestone = [...MILESTONES].reverse().find((value) => careCount >= value) ?? 0;
  const nextMilestone = MILESTONES.find((value) => value > careCount) ?? null;
  const today = now.toISOString().slice(0, 10);
  const caredToday = latest?.occurredAt.toISOString().slice(0, 10) === today;
  const paused =
    latest != null && now.getTime() - latest.occurredAt.getTime() > PAUSE_AFTER_DAYS * 86_400_000;
  const isNewMilestone = caredToday && milestone > 0 && careCount === milestone;
  return {
    petId,
    careCount,
    milestone,
    nextMilestone,
    expression: isNewMilestone ? 'celebrating' : caredToday ? 'happy' : 'resting',
    paused,
    latestCareType: latest?.type ?? null,
    latestCareAt: latest?.occurredAt.toISOString() ?? null,
  };
}

@Injectable()
export class NinoEvolutionService {
  constructor(
    @Inject(NINO_EVOLUTION_REPOSITORY) private readonly repo: NinoEvolutionRepositoryPort,
    private readonly pets: PetsService,
    @Inject(NINO_EVOLUTION_CLOCK) private readonly now: () => Date
  ) {}

  async get(petId: string, userId: string): Promise<NinoEvolution | null> {
    if (!(await this.pets.get(petId, userId))) return null;
    const events = await this.repo.listBondEvents(petId);
    return deriveNinoEvolution(petId, events, this.now());
  }
}

export { DAILY_CARE_CAP, MILESTONES, NINO_CARE_TYPES };
