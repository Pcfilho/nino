import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';

import type { Database } from '../../db/drizzle.module';
import {
  CampaignAlreadyOpenError,
  GenerationCampaignRepository,
} from './generation-campaign.repository';
import type { GenerationCampaignRow } from '../../db/schema/generation-campaigns';

function query(result: unknown[], whereValues: unknown[]) {
  const chain = {
    from: () => chain,
    where: (value: unknown) => { whereValues.push(value); return chain; },
    orderBy: () => chain,
    limit: () => chain,
    returning: async () => result,
    set: () => chain,
    then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

function openRow(): GenerationCampaignRow {
  const startsAt = new Date('2026-07-25T09:00:00Z');
  return {
    id: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
    label: 'campanha em curso',
    startsAt,
    endsAt: new Date('2026-07-27T09:00:00Z'),
    dailyGlobalLimit: 200,
    dailyRegenerationLimit: null,
    hardCapUsd: '20.000000',
    countsFrom: null,
    closedAt: null,
    closedReason: null,
    createdAt: startsAt,
    updatedAt: startsAt,
  };
}

function sqlOf(value: unknown): string {
  return new PgDialect().sqlToQuery(value as SQL).sql;
}

describe('GenerationCampaignRepository.active', () => {
  it('exige janela aberta E não encerrada à mão — campanha vencida ou fechada não vale mais', async () => {
    // Este predicado é a única coisa entre "a campanha acabou" e "o teto elevado continua valendo".
    const whereValues: unknown[] = [];
    const db = { select: () => query([], whereValues) } as unknown as Database;

    await new GenerationCampaignRepository(db).active(new Date('2026-07-26T00:00:00Z'));

    const condition = sqlOf(whereValues[0]);
    expect(condition).toContain('"starts_at" <=');
    expect(condition).toContain('"ends_at" >');
    expect(condition).toContain('"closed_at" is null');
  });
});

describe('GenerationCampaignRepository.open', () => {
  const input = {
    label: 'fim de semana',
    endsAt: new Date('2026-07-28T00:00:00Z'),
    dailyGlobalLimit: 200,
    hardCapUsd: 20,
  };

  function makeTx(existing: GenerationCampaignRow[]) {
    const inserted: Array<Record<string, unknown>> = [];
    const locks: string[] = [];
    const whereValues: unknown[] = [];
    const tx = {
      execute: jest.fn((statement: unknown) => { locks.push(sqlOf(statement)); }),
      select: jest.fn(() => query(existing, whereValues)),
      insert: jest.fn(() => ({
        values: (value: Record<string, unknown>) => {
          inserted.push(value);
          return { returning: async () => [value] };
        },
      })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    return { db, inserted, locks };
  }

  it('recusa abrir uma segunda campanha enquanto outra vale', async () => {
    // Duas campanhas simultâneas fariam o teto efetivo depender de qual linha o `active()`
    // devolvesse primeiro — teto de dinheiro não pode depender de ordenação.
    const { db, inserted } = makeTx([openRow()]);

    await expect(
      new GenerationCampaignRepository(db).open(input, new Date('2026-07-26T00:00:00Z')),
    ).rejects.toBeInstanceOf(CampaignAlreadyOpenError);
    expect(inserted).toHaveLength(0);
  });

  it('serializa a abertura na trava 118 e grava o teto de gasto com casas decimais', async () => {
    const { db, inserted, locks } = makeTx([]);
    const now = new Date('2026-07-26T00:00:00Z');

    const created = await new GenerationCampaignRepository(db).open({ ...input, countsFrom: now }, now);

    expect(locks).toEqual([expect.stringContaining('pg_advisory_xact_lock(118)')]);
    expect(created.label).toBe('fim de semana');
    expect(inserted[0]?.hardCapUsd).toBe('20.000000');
    expect(inserted[0]?.startsAt).toBe(now);
    expect(inserted[0]?.countsFrom).toBe(now);
    expect(inserted[0]?.dailyRegenerationLimit).toBeNull();
  });
});

describe('GenerationCampaignRepository.close', () => {
  it('não faz update quando não há campanha aberta', async () => {
    const whereValues: unknown[] = [];
    const update = jest.fn(() => query([], whereValues));
    const db = { select: () => query([], whereValues), update } as unknown as Database;

    const closed = await new GenerationCampaignRepository(db).close(new Date(), 'motivo');

    expect(closed).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('encerra a campanha aberta registrando quando e por quê', async () => {
    const whereValues: unknown[] = [];
    const now = new Date('2026-07-26T00:00:00Z');
    const updates: Array<Record<string, unknown>> = [];
    const db = {
      select: () => query([openRow()], whereValues),
      update: () => ({
        set: (value: Record<string, unknown>) => {
          updates.push(value);
          return { where: () => ({ returning: async () => [{ ...openRow(), ...value }] }) };
        },
      }),
    } as unknown as Database;

    const closed = await new GenerationCampaignRepository(db).close(now, 'acabou a campanha');

    expect(updates[0]).toMatchObject({ closedAt: now, closedReason: 'acabou a campanha' });
    expect(closed?.closedAt).toBe(now);
  });
});
