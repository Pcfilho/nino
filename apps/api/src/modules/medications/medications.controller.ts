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
  Query,
} from '@nestjs/common';
import {
  confirmMedicationDoseSchema,
  createMedicationSchema,
  medicationAgendaQuerySchema,
  updateMedicationSchema,
} from '@nino/shared';
import { createZodDto } from 'nestjs-zod';
import { CurrentUserId } from '../../auth/current-user.decorator';
import { MedicationsService } from './medications.service';
class CreateMedicationDto extends createZodDto(createMedicationSchema) {}
class UpdateMedicationDto extends createZodDto(updateMedicationSchema) {}
class ConfirmDoseDto extends createZodDto(confirmMedicationDoseSchema) {}
class MedicationAgendaQueryDto extends createZodDto(medicationAgendaQuerySchema) {}

@Controller('pets/:petId/medications')
export class MedicationsController {
  constructor(private readonly service: MedicationsService) {}
  @Post() async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() dto: CreateMedicationDto
  ) {
    const row = await this.service.create(petId, userId, createMedicationSchema.parse(dto));
    if (!row) throw new NotFoundException('pet not found');
    return row;
  }
  @Get() async list(@CurrentUserId() userId: string, @Param('petId') petId: string) {
    const rows = await this.service.list(petId, userId);
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }
  @Get('agenda') async agenda(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Query() query: MedicationAgendaQueryDto
  ) {
    const parsed = medicationAgendaQuerySchema.parse(query);
    const rows = await this.service.agenda(
      petId,
      userId,
      parsed.date,
      parsed.timezoneOffsetMinutes
    );
    if (!rows) throw new NotFoundException('pet not found');
    return rows;
  }
  @Get(':id') async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ) {
    const row = await this.service.get(id, petId, userId);
    if (!row) throw new NotFoundException('medication not found');
    return row;
  }
  @Patch(':id') async update(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: UpdateMedicationDto
  ) {
    const row = await this.service.update(id, petId, userId, updateMedicationSchema.parse(dto));
    if (!row) throw new NotFoundException('medication not found');
    return row;
  }
  @Delete(':id') @HttpCode(204) async remove(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string
  ) {
    if (!(await this.service.remove(id, petId, userId)))
      throw new NotFoundException('medication not found');
  }
  @Post(':id/doses') async confirm(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('id') id: string,
    @Body() dto: ConfirmDoseDto
  ) {
    const result = await this.service.confirmDose(
      petId,
      id,
      userId,
      confirmMedicationDoseSchema.parse(dto)
    );
    if (!result) throw new NotFoundException('medication not found');
    return result;
  }
}
