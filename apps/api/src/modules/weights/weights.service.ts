import { Inject, Injectable } from '@nestjs/common';
import {
  genId,
  type CreateWeightEntry,
  type UpdateWeightEntry,
  type WeightEntry,
} from '@nino/shared';

import type { WeightEntryRow } from '../../db/schema/weights';
import { WEIGHTS_REPOSITORY, type WeightsRepositoryPort } from './weights.repository.port';

@Injectable()
export class WeightsService {
  constructor(@Inject(WEIGHTS_REPOSITORY) private readonly repo: WeightsRepositoryPort) {}

  private view(row: WeightEntryRow): WeightEntry {
    return {
      id: row.id,
      petId: row.petId,
      weightKg: Number(row.weightKg),
      measuredAt: row.measuredAt,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async create(petId: string, userId: string, input: CreateWeightEntry) {
    const row = await this.repo.create(
      { ...input, weightKg: String(input.weightKg), id: genId(), petId, createdBy: userId },
      userId
    );
    return row ? this.view(row) : null;
  }

  async list(petId: string, userId: string) {
    const rows = await this.repo.list(petId, userId);
    return rows?.map((row) => this.view(row)) ?? null;
  }

  async get(id: string, petId: string, userId: string) {
    const row = await this.repo.find(id, petId, userId);
    return row ? this.view(row) : null;
  }

  async update(id: string, petId: string, userId: string, input: UpdateWeightEntry) {
    const row = await this.repo.update(id, petId, userId, input);
    return row ? this.view(row) : null;
  }

  async remove(id: string, petId: string, userId: string) {
    return (await this.repo.softDelete(id, petId, userId)) != null;
  }
}
