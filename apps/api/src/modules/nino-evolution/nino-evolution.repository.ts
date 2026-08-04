import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { NINO_CARE_TYPES, type NinoCareType } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { ninoBondEvents } from '../../db/schema/nino-bond-events';
import type { NinoEvolutionRepositoryPort } from './nino-evolution.repository.port';

@Injectable()
export class NinoEvolutionRepository implements NinoEvolutionRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async listBondEvents(petId: string): Promise<Array<{ type: NinoCareType; occurredAt: Date }>> {
    const rows = await this.db
      .select({ type: ninoBondEvents.type, occurredAt: ninoBondEvents.occurredAt })
      .from(ninoBondEvents)
      .where(andCareType(petId))
      .orderBy(asc(ninoBondEvents.occurredAt));
    return rows.map((row) => ({ ...row, type: row.type as NinoCareType }));
  }
}

function andCareType(petId: string) {
  return and(eq(ninoBondEvents.petId, petId), inArray(ninoBondEvents.type, NINO_CARE_TYPES));
}
