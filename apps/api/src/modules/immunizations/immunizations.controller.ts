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
  createImmunizationSchema,
  updateImmunizationSchema,
  type Immunization,
  type ImmunizationCareEvent,
  type CoreVaccinationWallet,
} from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { ImmunizationsService } from './immunizations.service';

class CreateImmunizationDto extends createZodDto(createImmunizationSchema) {}
class UpdateImmunizationDto extends createZodDto(updateImmunizationSchema) {}

@Controller('pets/:petId/immunizations')
export class ImmunizationsController {
  constructor(private readonly service: ImmunizationsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() dto: CreateImmunizationDto
  ): Promise<{ immunization: Immunization; careEvent: ImmunizationCareEvent }> {
    const result = await this.service.create(petId, userId, createImmunizationSchema.parse(dto));
    if (!result) throw new NotFoundException('pet not found');
    return result;
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string
  ): Promise<Immunization[]> {
    const rows = await this.service.list(petId, userId);
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }

  @Get('core')
  async coreWallet(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string
  ): Promise<CoreVaccinationWallet> {
    const wallet = await this.service.coreWallet(petId, userId);
    if (!wallet) throw new NotFoundException('pet not found');
    return wallet;
  }

  @Get(':id')
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ): Promise<Immunization> {
    const row = await this.service.get(id, petId, userId);
    if (!row) throw new NotFoundException('immunization not found');
    return row;
  }

  @Patch(':id')
  async update(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: UpdateImmunizationDto
  ): Promise<Immunization> {
    const row = await this.service.update(id, petId, userId, updateImmunizationSchema.parse(dto));
    if (!row) throw new NotFoundException('immunization not found');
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
      throw new NotFoundException('immunization not found');
    }
  }
}
