import { BadRequestException } from '@nestjs/common';
import { coreVaccinationWalletSchema, type CreateImmunization, type Species } from '@nino/shared';

import type { ImmunizationRow, NewImmunizationRow } from '../../db/schema/immunizations';
import type { PetsService } from '../pets/pets.service';
import { ImmunizationsService } from './immunizations.service';
import type { ImmunizationsRepositoryPort } from './immunizations.repository.port';

class FakeImmunizationsRepository implements ImmunizationsRepositoryPort {
  rows = new Map<string, ImmunizationRow>();
  members = new Set<string>();

  constructor(
    private readonly ownerId: string,
    private readonly petId: string
  ) {
    this.members.add(`${ownerId}:${petId}`);
  }

  async create(row: NewImmunizationRow, userId: string) {
    if (!this.members.has(`${userId}:${row.petId}`)) return null;
    const stored = {
      ...row,
      coreVaccineKey: row.coreVaccineKey ?? null,
      product: row.product ?? null,
      nextDueAt: row.nextDueAt ?? null,
      notes: row.notes ?? null,
      reminderDaysBefore: row.reminderDaysBefore ?? 7,
      createdBy: row.createdBy ?? null,
      createdAt: new Date('2026-07-19T12:00:00.000Z'),
      updatedAt: new Date('2026-07-19T12:00:00.000Z'),
      deletedAt: null,
    } satisfies ImmunizationRow;
    this.rows.set(stored.id, stored);
    return stored;
  }

  async list(petId: string, userId: string) {
    if (!this.members.has(`${userId}:${petId}`)) return null;
    return [...this.rows.values()]
      .filter((row) => row.petId === petId && !row.deletedAt)
      .sort(
        (left, right) =>
          right.administeredAt.localeCompare(left.administeredAt) ||
          right.createdAt.getTime() - left.createdAt.getTime()
      );
  }

  async find(id: string, petId: string, userId: string) {
    if (!this.members.has(`${userId}:${petId}`)) return null;
    const row = this.rows.get(id);
    return row?.petId === petId && !row.deletedAt ? row : null;
  }

  async update(id: string, petId: string, userId: string, patch: Partial<ImmunizationRow>) {
    const row = await this.find(id, petId, userId);
    if (!row) return null;
    const updated = { ...row, ...patch, updatedAt: new Date('2026-07-19T13:00:00.000Z') };
    this.rows.set(id, updated);
    return updated;
  }

  async softDelete(id: string, petId: string, userId: string) {
    return this.update(id, petId, userId, { deletedAt: new Date() });
  }
}

const ownerId = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
const strangerId = '018f47e2-7d9a-7f21-a506-4b6be6f27abd';
const petId = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const input: CreateImmunization = {
  kind: 'vaccine',
  coreVaccineKey: null,
  name: 'V10',
  product: 'Vacina V10',
  administeredAt: '2026-07-19',
  nextDueAt: '2026-07-25',
  reminderDaysBefore: 7,
  notes: null,
};

function fakePetsService(owner: string, species: Species): PetsService {
  return {
    get: async (requestedPetId: string, userId: string) =>
      requestedPetId === petId && userId === owner
        ? {
            id: petId,
            name: 'Nina',
            species,
            sizeCategory: null,
            breed: null,
            baseColor: null,
            birthdate: null,
            birthdateIsEstimated: false,
            sex: null,
            neutered: null,
            photoUri: null,
            avatarUri: null,
            createdAt: '2026-07-19T12:00:00.000Z',
            updatedAt: '2026-07-19T12:00:00.000Z',
          }
        : null,
  } as PetsService;
}

function makeService(repo: ImmunizationsRepositoryPort, species: Species = 'dog') {
  return new ImmunizationsService(
    repo,
    () => new Date('2026-07-19T12:00:00.000Z'),
    fakePetsService(ownerId, species)
  );
}

describe('ImmunizationsService', () => {
  it('logs an application as care and derives due status', async () => {
    const repo = new FakeImmunizationsRepository(ownerId, petId);
    const service = makeService(repo);

    const result = await service.create(petId, ownerId, input);

    expect(result?.immunization.status).toBe('due_soon');
    expect(result?.careEvent).toMatchObject({ type: 'immunization_logged', petId });
  });

  it('rejects users outside the pet membership', async () => {
    const repo = new FakeImmunizationsRepository(ownerId, petId);
    const service = makeService(repo);

    await expect(service.create(petId, strangerId, input)).resolves.toBeNull();
    await expect(service.list(petId, strangerId)).resolves.toBeNull();
  });

  it('updates and soft-deletes an authorized record', async () => {
    const repo = new FakeImmunizationsRepository(ownerId, petId);
    const service = makeService(repo);
    const created = await service.create(petId, ownerId, input);

    await expect(
      service.update(created!.immunization.id, petId, ownerId, { nextDueAt: '2026-08-20' })
    ).resolves.toMatchObject({ status: 'up_to_date' });
    await expect(service.remove(created!.immunization.id, petId, ownerId)).resolves.toBe(true);
    await expect(service.list(petId, ownerId)).resolves.toEqual([]);
  });

  it('seeds the dog core wallet as a not-registered document', async () => {
    const service = makeService(new FakeImmunizationsRepository(ownerId, petId));

    const wallet = await service.coreWallet(petId, ownerId);

    expect(coreVaccinationWalletSchema.parse(wallet)).toMatchObject({
      species: 'dog',
      source: 'wsava_vgg_2024',
      items: [
        {
          key: 'dog_polyvalent',
          antigens: ['cdv', 'cav', 'cpv_2'],
          status: 'not_registered',
          latestImmunization: null,
        },
        {
          key: 'rabies',
          antigens: ['rabies'],
          status: 'not_registered',
          latestImmunization: null,
        },
      ],
    });
  });

  it('seeds the cat core wallet and overlays a confirmed core record', async () => {
    const repo = new FakeImmunizationsRepository(ownerId, petId);
    const service = makeService(repo, 'cat');
    await service.create(petId, ownerId, {
      ...input,
      coreVaccineKey: 'cat_trivalent',
      name: 'Triplice felina',
      administeredAt: '2025-07-19',
      nextDueAt: '2026-07-18',
    });
    await service.create(petId, ownerId, {
      ...input,
      coreVaccineKey: 'cat_trivalent',
      name: 'Triplice felina',
      administeredAt: '2026-07-19',
      nextDueAt: '2026-07-25',
    });

    const wallet = await service.coreWallet(petId, ownerId);

    expect(wallet?.items).toEqual([
      expect.objectContaining({
        key: 'cat_trivalent',
        antigens: ['fpv', 'fhv_1', 'fcv'],
        status: 'due_soon',
        latestImmunization: expect.objectContaining({
          coreVaccineKey: 'cat_trivalent',
          administeredAt: '2026-07-19',
        }),
      }),
      expect.objectContaining({ key: 'rabies', status: 'not_registered' }),
    ]);
  });

  it('does not expose the core wallet outside pet membership', async () => {
    const service = makeService(new FakeImmunizationsRepository(ownerId, petId));

    await expect(service.coreWallet(petId, strangerId)).resolves.toBeNull();
  });

  it('rejects a core key from another species or a non-vaccine kind', async () => {
    const repo = new FakeImmunizationsRepository(ownerId, petId);
    const service = makeService(repo, 'dog');

    await expect(
      service.create(petId, ownerId, { ...input, coreVaccineKey: 'cat_trivalent' })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(petId, ownerId, {
        ...input,
        kind: 'dewormer',
        coreVaccineKey: 'dog_polyvalent',
      })
    ).rejects.toBeInstanceOf(BadRequestException);

    const created = await service.create(petId, ownerId, {
      ...input,
      coreVaccineKey: 'dog_polyvalent',
    });
    await expect(
      service.update(created!.immunization.id, petId, ownerId, { kind: 'dewormer' })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.update(created!.immunization.id, petId, ownerId, {
        coreVaccineKey: 'cat_trivalent',
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
