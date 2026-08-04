import type { NewWeightEntryRow, WeightEntryRow } from '../../db/schema/weights';
import type { WeightsRepositoryPort } from './weights.repository.port';
import { WeightsService } from './weights.service';

class FakeWeightsRepo implements WeightsRepositoryPort {
  row: WeightEntryRow | null = null;
  async create(input: NewWeightEntryRow) {
    this.row = {
      ...input,
      notes: input.notes ?? null,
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

describe('WeightsService', () => {
  it('converts the Postgres decimal to a contract number', async () => {
    const service = new WeightsService(new FakeWeightsRepo());
    await expect(
      service.create(
        '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
        '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
        {
          weightKg: 12.5,
          measuredAt: '2026-07-19',
          notes: null,
        }
      )
    ).resolves.toMatchObject({ weightKg: 12.5, measuredAt: '2026-07-19' });
  });
});
