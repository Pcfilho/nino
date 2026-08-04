import type { DietPlanRow, NewDietPlanRow } from '../../db/schema/diets';
import type { DietsRepositoryPort } from './diets.repository.port';
import { DietsService } from './diets.service';

class FakeDietsRepo implements DietsRepositoryPort {
  row: DietPlanRow | null = null;
  async create(input: NewDietPlanRow) {
    this.row = {
      ...input,
      notes: input.notes ?? null,
      active: input.active ?? true,
      createdBy: input.createdBy ?? null,
      createdAt: new Date('2026-07-19T12:00:00Z'),
      updatedAt: new Date('2026-07-19T12:00:00Z'),
      deletedAt: null,
    };
    return this.row;
  }
  async list() {
    return this.row ? [this.row] : [];
  }
  async find() {
    return this.row;
  }
  async update() {
    return this.row;
  }
  async softDelete() {
    return this.row;
  }
}

describe('DietsService', () => {
  it('maps decimal portions to contract numbers', async () => {
    const service = new DietsService(new FakeDietsRepo());
    await expect(
      service.create(
        '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
        '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
        {
          foodName: 'Ração habitual',
          portionAmount: 80,
          portionUnit: 'g',
          mealsPerDay: 2,
          times: ['08:00', '20:00'],
          notes: null,
          active: true,
        }
      )
    ).resolves.toMatchObject({ portionAmount: 80, mealsPerDay: 2 });
  });

  it('rejects an update that makes meal count and times inconsistent', async () => {
    const repo = new FakeDietsRepo();
    const service = new DietsService(repo);
    const created = await service.create(
      '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
      '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
      {
        foodName: 'Ração',
        portionAmount: 50,
        portionUnit: 'g',
        mealsPerDay: 2,
        times: ['08:00', '20:00'],
        notes: null,
        active: true,
      }
    );
    await expect(
      service.update(created!.id, created!.petId, '018f47e2-7d9a-7f21-a506-4b6be6f27abc', {
        mealsPerDay: 3,
      })
    ).rejects.toThrow();
  });
});
