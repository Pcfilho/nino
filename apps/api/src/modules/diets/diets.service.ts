import { Inject, Injectable } from '@nestjs/common';
import {
  createDietPlanSchema,
  genId,
  type CreateDietPlan,
  type DietPlan,
  type UpdateDietPlan,
} from '@nino/shared';

import type { DietPlanRow } from '../../db/schema/diets';
import { DIETS_REPOSITORY, type DietsRepositoryPort } from './diets.repository.port';

@Injectable()
export class DietsService {
  constructor(@Inject(DIETS_REPOSITORY) private readonly repo: DietsRepositoryPort) {}

  private view(row: DietPlanRow): DietPlan {
    return {
      id: row.id,
      petId: row.petId,
      foodName: row.foodName,
      portionAmount: Number(row.portionAmount),
      portionUnit: row.portionUnit,
      mealsPerDay: row.mealsPerDay,
      times: row.times,
      notes: row.notes,
      active: row.active,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async create(petId: string, userId: string, input: CreateDietPlan) {
    const row = await this.repo.create(
      {
        ...input,
        portionAmount: String(input.portionAmount),
        id: genId(),
        petId,
        createdBy: userId,
      },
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
  async update(id: string, petId: string, userId: string, patch: UpdateDietPlan) {
    const current = await this.repo.find(id, petId, userId);
    if (!current) return null;
    const merged = createDietPlanSchema.parse({ ...this.view(current), ...patch });
    const row = await this.repo.update(id, petId, userId, merged);
    return row ? this.view(row) : null;
  }
  async remove(id: string, petId: string, userId: string) {
    return (await this.repo.softDelete(id, petId, userId)) != null;
  }
}
