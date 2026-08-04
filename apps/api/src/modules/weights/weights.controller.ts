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
import { createWeightEntrySchema, updateWeightEntrySchema, type WeightEntry } from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { WeightsService } from './weights.service';

class CreateWeightEntryDto extends createZodDto(createWeightEntrySchema) {}
class UpdateWeightEntryDto extends createZodDto(updateWeightEntrySchema) {}

@Controller('pets/:petId/weights')
export class WeightsController {
  constructor(private readonly service: WeightsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() dto: CreateWeightEntryDto
  ): Promise<WeightEntry> {
    const row = await this.service.create(petId, userId, createWeightEntrySchema.parse(dto));
    if (!row) throw new NotFoundException('pet not found');
    return row;
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string
  ): Promise<WeightEntry[]> {
    const rows = await this.service.list(petId, userId);
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }

  @Get(':id')
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<WeightEntry> {
    const row = await this.service.get(id, petId, userId);
    if (!row) throw new NotFoundException('weight entry not found');
    return row;
  }

  @Patch(':id')
  async update(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWeightEntryDto
  ): Promise<WeightEntry> {
    const row = await this.service.update(id, petId, userId, updateWeightEntrySchema.parse(dto));
    if (!row) throw new NotFoundException('weight entry not found');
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
      throw new NotFoundException('weight entry not found');
  }
}
