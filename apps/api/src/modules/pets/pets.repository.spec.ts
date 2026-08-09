import { getTableName } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getTableConfig } from 'drizzle-orm/pg-core';

import type { Database } from '../../db/drizzle.module';
import * as schema from '../../db/schema';
import { generationJobs } from '../../db/schema/generation-jobs';
import { medicalRecords } from '../../db/schema/medical-records';
import { pets, type PetRow } from '../../db/schema/pets';
import { InMemoryStorage } from '../generation/storage.port';
import type { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import { collectPetStorageRefs, PetsRepository } from './pets.repository';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const OWNER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
const CO_TUTOR_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27a12';

function petRowFixture(overrides: Partial<PetRow> = {}): PetRow {
  return {
    id: PET_ID,
    name: 'Nina',
    species: 'cat',
    sizeCategory: 'small',
    breed: null,
    baseColor: null,
    birthdate: null,
    birthdateIsEstimated: false,
    sex: null,
    neutered: null,
    photoUri: null,
    avatarUri: null,
    createdAt: new Date('2026-07-19T12:00:00Z'),
    updatedAt: new Date('2026-07-19T12:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

type CapturedQuery = { text: string; params: readonly unknown[] };

class RecordingPgClient {
  readonly queries: CapturedQuery[] = [];

  constructor(private readonly rowsByTable: Record<string, Record<string, unknown>[]> = {}) {}

  async query(config: unknown, params: readonly unknown[] = []) {
    const text = typeof config === 'string' ? config : String((config as { text: string }).text);
    this.queries.push({ text, params });
    return { rows: this.rowsFor(text) };
  }

  private rowsFor(text: string): unknown[][] {
    const parsed = /^select (.+?) from "([a-z_]+)"/s.exec(text);
    if (!parsed) return [];
    const [, selectList, table] = parsed;
    const columns = selectList
      .split(', ')
      .map((column) => column.replaceAll('"', '').split('.').pop()!)
      .map((column) => column.replaceAll(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()));
    return (this.rowsByTable[table] ?? []).map((row) =>
      columns.map((column) => row[column] ?? null)
    );
  }

  get statements(): string[] {
    return this.queries.map(({ text }) => text);
  }

  deletes(table: string): CapturedQuery[] {
    return this.queries.filter(({ text }) => text.startsWith(`delete from "${table}"`));
  }

  indexOf(prefix: string): number {
    return this.queries.findIndex(({ text }) => text.startsWith(prefix));
  }
}

function fakeStorageDeletions() {
  return { schedule: jest.fn().mockResolvedValue(0) } as unknown as StorageDeletionRepository & {
    schedule: jest.Mock;
  };
}

function buildRepo(rowsByTable: Record<string, Record<string, unknown>[]>) {
  const client = new RecordingPgClient(rowsByTable);
  const db = drizzle(client as never, { schema }) as unknown as Database;
  const storageDeletions = fakeStorageDeletions();
  const repo = new PetsRepository(db, new InMemoryStorage('memory://nino'), storageDeletions);
  return { repo, client, storageDeletions };
}

describe('PetsRepository.deletePet — a decisão da #423', () => {
  it('pet EXCLUSIVO: agenda o storage no outbox e só então apaga as linhas, na MESMA tx', async () => {
    const pet = petRowFixture({
      photoUri: 'memory://nino/jobs/a/input',
      avatarUri: 'memory://nino/jobs/a/heroi.png',
    });
    const { repo, client, storageDeletions } = buildRepo({
      pets: [pet as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }],
    });

    const result = await repo.deletePet(PET_ID, OWNER_ID);

    expect(result).toEqual({
      storageRefs: expect.arrayContaining([
        'memory://nino/jobs/a/input',
        'memory://nino/jobs/a/heroi.png',
      ]),
      shared: false,
    });
    expect(storageDeletions.schedule).toHaveBeenCalledWith(
      expect.arrayContaining([
        'memory://nino/jobs/a/input',
        'memory://nino/jobs/a/heroi.png',
      ]),
      'pet_deleted',
      expect.anything()
    );
    expect(client.statements.filter((text) => text === 'begin')).toHaveLength(1);
    expect(client.statements.at(-1)).toBe('commit');
  });

  it('pet EXCLUSIVO: apaga a LINHA de `pets` — nada de `deleted_at`', async () => {
    const { repo, client } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }],
    });

    await repo.deletePet(PET_ID, OWNER_ID);

    expect(client.deletes('pets')).toEqual([
      { text: 'delete from "pets" where "pets"."id" = $1', params: [PET_ID] },
    ]);
    expect(client.statements.filter((text) => text.startsWith('update "pets"'))).toEqual([]);
  });

  it('pet EXCLUSIVO: apaga os `generation_jobs` do pet, pelo id do conjunto já agendado', async () => {
    const { repo, client } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }],
      generation_jobs: [
        { id: 'job-1', inputPhotoRef: 'memory://nino/jobs/job-1/input', result: null },
        { id: 'job-2', inputPhotoRef: 'memory://nino/jobs/job-2/input', result: null },
      ],
    });

    await repo.deletePet(PET_ID, OWNER_ID);

    expect(client.deletes('generation_jobs')).toEqual([
      {
        text: 'delete from "generation_jobs" where "generation_jobs"."id" in ($1, $2)',
        params: ['job-1', 'job-2'],
      },
    ]);
  });

  it('o histórico de saúde só desaparece porque o FK cascateia — e ele cascateia', () => {
    const cascadeFromPets = getTableConfig(medicalRecords)
      .foreignKeys.map((fk) => {
        const reference = fk.reference();
        return {
          columns: reference.columns.map((column) => column.name),
          foreignTable: getTableName(reference.foreignTable),
          onDelete: fk.onDelete,
        };
      })
      .find(({ foreignTable }) => foreignTable === 'pets');

    expect(cascadeFromPets).toEqual({
      columns: ['pet_id'],
      foreignTable: 'pets',
      onDelete: 'cascade',
    });
  });

  it('`generation_jobs` não tem FK para `pets` — por isso o DELETE explícito é obrigatório', () => {
    const references = getTableConfig(generationJobs).foreignKeys.map((fk) =>
      getTableName(fk.reference().foreignTable)
    );

    expect(references).not.toContain('pets');
  });

  it('pet EXCLUSIVO: os DELETEs vêm DEPOIS do advisory lock 117, não antes', async () => {
    const { repo, client } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }],
      generation_jobs: [{ id: 'job-1', inputPhotoRef: 'memory://nino/jobs/job-1/input', result: null }],
    });

    await repo.deletePet(PET_ID, OWNER_ID);

    const lock = client.indexOf('SELECT pg_advisory_xact_lock(117)');
    expect(lock).toBeGreaterThan(-1);
    expect(client.indexOf('delete from "generation_jobs"')).toBeGreaterThan(lock);
    expect(client.indexOf('delete from "pets"')).toBeGreaterThan(lock);
    expect(client.indexOf('select "id", "name"')).toBeLessThan(lock);
    expect(client.indexOf('select "user_id" from "pet_members"')).toBeLessThan(lock);
  });

  it('pet COMPARTILHADO: sai só o vínculo de quem pediu — nada de storage, nada de soft delete', async () => {
    const pet = petRowFixture({ avatarUri: 'memory://nino/jobs/a/heroi.png' });
    const { repo, client, storageDeletions } = buildRepo({
      pets: [pet as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }, { userId: CO_TUTOR_ID }],
    });

    const result = await repo.deletePet(PET_ID, OWNER_ID);

    expect(result).toEqual({ storageRefs: [], shared: true });
    expect(storageDeletions.schedule).not.toHaveBeenCalled();
    expect(client.deletes('pet_members')).toEqual([
      {
        text: 'delete from "pet_members" where ("pet_members"."pet_id" = $1 and "pet_members"."user_id" = $2)',
        params: [PET_ID, OWNER_ID],
      },
    ]);
    expect(client.statements.filter((text) => text.startsWith('update "pets"'))).toEqual([]);
  });

  it('pet COMPARTILHADO: nenhum DELETE em pets/generation_jobs/medical_records, nem leitura delas', async () => {
    const { repo, client } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }, { userId: CO_TUTOR_ID }],
      medical_records: [{ attachments: [{ url: 'memory://nino/medical-records/p/r/exame.pdf' }] }],
      generation_jobs: [{ id: 'job-1', inputPhotoRef: 'memory://nino/jobs/job-1/input', result: null }],
    });

    await repo.deletePet(PET_ID, OWNER_ID);

    expect(client.deletes('pets')).toEqual([]);
    expect(client.deletes('generation_jobs')).toEqual([]);
    expect(client.deletes('medical_records')).toEqual([]);
    expect(client.statements.filter((text) => text.includes('from "medical_records"'))).toEqual([]);
    expect(client.statements.filter((text) => text.includes('from "generation_jobs"'))).toEqual([]);
  });

  it('usuário sem membership no pet: devolve null, não toca em nada', async () => {
    const { repo, client, storageDeletions } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: CO_TUTOR_ID }],
    });

    await expect(repo.deletePet(PET_ID, OWNER_ID)).resolves.toBeNull();

    expect(storageDeletions.schedule).not.toHaveBeenCalled();
    expect(client.statements.filter((text) => text.startsWith('delete from'))).toEqual([]);
    expect(client.statements.filter((text) => text.startsWith('update'))).toEqual([]);
  });

  it('pet inexistente (ou já apagado): devolve null antes de travar qualquer coisa', async () => {
    const { repo, client, storageDeletions } = buildRepo({});

    await expect(repo.deletePet(PET_ID, OWNER_ID)).resolves.toBeNull();

    expect(storageDeletions.schedule).not.toHaveBeenCalled();
    expect(client.indexOf('SELECT pg_advisory_xact_lock(117)')).toBe(-1);
    expect(client.statements.filter((text) => text.startsWith('delete from'))).toEqual([]);
  });
});

describe('collectPetStorageRefs', () => {
  const storage = new InMemoryStorage('memory://nino');

  it('inclui foto original, cartoon, anexos médicos e refs de job — sem duplicar', () => {
    const pet = petRowFixture({
      photoUri: 'memory://nino/jobs/job-1/input',
      avatarUri: 'memory://nino/jobs/job-1/heroi.png',
    });

    const refs = collectPetStorageRefs(
      storage,
      pet,
      [
        {
          attachments: [
            {
              id: 'a1',
              name: 'exame.pdf',
              mimeType: 'application/pdf',
              url: 'memory://nino/medical-records/pet/r/exame.pdf',
            },
          ],
        },
      ],
      [
        {
          id: 'job-1',
          inputPhotoRef: 'memory://nino/jobs/job-1/input',
          result: {
            portraitUrl: 'memory://nino/jobs/job-1/heroi.png',
            bustUrl: 'memory://nino/jobs/job-1/bust.png',
          },
        },
      ]
    );

    expect(new Set(refs)).toEqual(
      new Set([
        'memory://nino/jobs/job-1/input',
        'memory://nino/jobs/job-1/heroi.png',
        'memory://nino/jobs/job-1/bust.png',
        'memory://nino/medical-records/pet/r/exame.pdf',
      ])
    );
    expect(refs.filter((ref) => ref === 'memory://nino/jobs/job-1/heroi.png')).toHaveLength(1);
  });

  it('NÃO apaga ref arbitrária plantada em inputPhotoRef — mesma cerca de collectAccountStorageRefs', () => {
    const alvoDaVitima = 'memory://nino/medical-records/pet-da-vitima/rec/exame.pdf';
    const pet = petRowFixture();

    const refs = collectPetStorageRefs(storage, pet, [], [
      { id: 'job-plantado', inputPhotoRef: alvoDaVitima, result: null },
    ]);

    expect(refs).not.toContain(alvoDaVitima);
    expect(refs).toEqual([]);
  });

  it('avatar/foto que não são nossos (URL externa) não entram na lista', () => {
    const pet = petRowFixture({ avatarUri: 'https://exemplo.com/foto.png' });

    const refs = collectPetStorageRefs(storage, pet, [], []);

    expect(refs).toEqual([]);
  });
});

describe('pets.deleted_at — sem escritor em produção', () => {
  it('a coluna continua existindo, e ninguém a escreve pelo caminho de exclusão', async () => {
    expect(getTableConfig(pets).columns.map((column) => column.name)).toContain('deleted_at');

    const { repo, client } = buildRepo({
      pets: [petRowFixture() as unknown as Record<string, unknown>],
      pet_members: [{ userId: OWNER_ID }],
    });
    await repo.deletePet(PET_ID, OWNER_ID);

    expect(client.statements.filter((text) => text.includes('"deleted_at" ='))).toEqual([]);
  });
});
