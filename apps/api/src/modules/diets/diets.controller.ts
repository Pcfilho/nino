import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { createDietPlanSchema, updateDietPlanSchema, type DietPlan } from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { DietsService } from './diets.service';

class CreateDietPlanDto extends createZodDto(createDietPlanSchema) {}
class UpdateDietPlanDto extends createZodDto(updateDietPlanSchema) {}

@Controller('pets/:petId/diets')
export class DietsController {
  constructor(private readonly service: DietsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() dto: CreateDietPlanDto
  ): Promise<DietPlan> {
    const row = await this.service.create(petId, userId, createDietPlanSchema.parse(dto));
    if (!row) throw new NotFoundException('pet not found');
    return row;
  }
  @Get()
  async list(@CurrentUserId() userId: string, @Param('petId') petId: string): Promise<DietPlan[]> {
    const rows = await this.service.list(petId, userId);
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }
  @Get(':id')
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<DietPlan> {
    const row = await this.service.get(id, petId, userId);
    if (!row) throw new NotFoundException('diet plan not found');
    return row;
  }
  @Patch(':id')
  async update(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDietPlanDto
  ): Promise<DietPlan> {
    const row = await this.service.update(id, petId, userId, updateDietPlanSchema.parse(dto));
    if (!row) throw new NotFoundException('diet plan not found');
    return row;
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<void> {
    if (!(await this.service.remove(id, petId, userId)))
      throw new NotFoundException('diet plan not found');
  }
}
