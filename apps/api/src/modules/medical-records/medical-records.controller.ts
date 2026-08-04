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
import {
  createMedicalRecordSchema,
  updateMedicalRecordSchema,
  type MedicalRecord,
} from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { MedicalRecordsService } from './medical-records.service';

class CreateMedicalRecordDto extends createZodDto(createMedicalRecordSchema) {}
class UpdateMedicalRecordDto extends createZodDto(updateMedicalRecordSchema) {}

@Controller('pets/:petId/medical-records')
export class MedicalRecordsController {
  constructor(private readonly service: MedicalRecordsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() dto: CreateMedicalRecordDto
  ): Promise<MedicalRecord> {
    const row = await this.service.create(petId, userId, createMedicalRecordSchema.parse(dto));
    if (!row) throw new NotFoundException('pet not found');
    return row;
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string
  ): Promise<MedicalRecord[]> {
    const rows = await this.service.list(petId, userId);
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }

  @Get(':id')
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<MedicalRecord> {
    const row = await this.service.get(id, petId, userId);
    if (!row) throw new NotFoundException('medical record not found');
    return row;
  }

  @Patch(':id')
  async update(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: UpdateMedicalRecordDto
  ): Promise<MedicalRecord> {
    const row = await this.service.update(
      id,
      petId,
      userId,
      updateMedicalRecordSchema.parse(dto)
    );
    if (!row) throw new NotFoundException('medical record not found');
    return row;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<void> {
    if (!(await this.service.remove(id, petId, userId))) {
      throw new NotFoundException('medical record not found');
    }
  }
}
