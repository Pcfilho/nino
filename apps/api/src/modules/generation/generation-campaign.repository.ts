import { Inject, Injectable } from '@nestjs/common';
import { and, desc, gt, isNull, lte, sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { genId } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import {
  generationCampaigns,
  type GenerationCampaignRow,
} from '../../db/schema/generation-campaigns';

export interface OpenCampaignInput {
  label: string;
  endsAt: Date;
  dailyGlobalLimit: number;
  dailyRegenerationLimit?: number | null;
  hardCapUsd: number;
  /** Adianta o início da contagem do dia — o "reset" sob demanda. */
  countsFrom?: Date | null;
}

export class CampaignAlreadyOpenError extends Error {
  constructor(readonly current: GenerationCampaignRow) {
    super(`já existe campanha aberta: ${current.label} (${current.id})`);
    this.name = 'CampaignAlreadyOpenError';
  }
}

/**
 * Leitura e escrita da campanha de geração (#399).
 *
 * Sem rota HTTP, de propósito — o mesmo critério do `spend:report`: isto é controle de gasto real,
 * e a proteção dele é o acesso ao banco (Cloud SQL), não um token novo pendurado numa rota nova.
 * Uma rota administrativa exigiria segredo próprio, rotação e vigilância; a alavanca não vale
 * essa superfície.
 */
@Injectable()
export class GenerationCampaignRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** Campanha valendo AGORA: janela aberta e não encerrada à mão. */
  async active(now: Date): Promise<GenerationCampaignRow | null> {
    const rows = await this.db
      .select()
      .from(generationCampaigns)
      .where(
        and(
          lte(generationCampaigns.startsAt, now),
          gt(generationCampaigns.endsAt, now),
          isNull(generationCampaigns.closedAt),
        ),
      )
      // Só uma pode estar aberta (ver `open`), mas ordenar mantém a leitura determinística caso
      // alguém insira uma linha na mão no banco.
      .orderBy(desc(generationCampaigns.startsAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * Abre uma campanha. Recusa se já houver outra valendo: duas campanhas simultâneas fariam o
   * teto efetivo depender de qual linha o `active()` devolvesse primeiro — teto de dinheiro não
   * pode depender de ordenação. A trava serializa duas aberturas concorrentes.
   */
  async open(input: OpenCampaignInput, now: Date): Promise<GenerationCampaignRow> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(118)`);
      const current = await this.activeIn(tx, now);
      if (current) throw new CampaignAlreadyOpenError(current);
      const [created] = await tx
        .insert(generationCampaigns)
        .values({
          id: genId(),
          label: input.label,
          startsAt: now,
          endsAt: input.endsAt,
          dailyGlobalLimit: input.dailyGlobalLimit,
          dailyRegenerationLimit: input.dailyRegenerationLimit ?? null,
          hardCapUsd: input.hardCapUsd.toFixed(6),
          countsFrom: input.countsFrom ?? null,
        })
        .returning();
      return created!;
    });
  }

  /** Encerra a campanha aberta. Devolve `null` quando não havia nenhuma. */
  async close(now: Date, reason: string): Promise<GenerationCampaignRow | null> {
    const current = await this.active(now);
    if (!current) return null;
    const [closed] = await this.db
      .update(generationCampaigns)
      .set({ closedAt: now, closedReason: reason, updatedAt: now })
      .where(eq(generationCampaigns.id, current.id))
      .returning();
    return closed ?? null;
  }

  private async activeIn(tx: Database, now: Date): Promise<GenerationCampaignRow | null> {
    const rows = await tx
      .select()
      .from(generationCampaigns)
      .where(
        and(
          lte(generationCampaigns.startsAt, now),
          gt(generationCampaigns.endsAt, now),
          isNull(generationCampaigns.closedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }
}
