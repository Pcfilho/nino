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
import { createPetProfileSchema, updatePetProfileSchema, type PetProfile } from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { PetsService } from './pets.service';

class CreatePetDto extends createZodDto(createPetProfileSchema) {}
class UpdatePetDto extends createZodDto(updatePetProfileSchema) {}

@Controller('pets')
export class PetsController {
  constructor(private readonly service: PetsService) {}

  @Post()
  async create(@CurrentUserId() userId: string, @Body() dto: CreatePetDto): Promise<PetProfile> {
    return this.service.create(userId, createPetProfileSchema.parse(dto));
  }

  @Get()
  list(@CurrentUserId() userId: string): Promise<PetProfile[]> {
    return this.service.list(userId);
  }

  @Get(':id')
  async get(@CurrentUserId() userId: string, @Param('id') id: string): Promise<PetProfile> {
    const pet = await this.service.get(id, userId);
    if (!pet) throw new NotFoundException('pet not found');
    return pet;
  }

  @Patch(':id')
  async update(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePetDto
  ): Promise<PetProfile> {
    const pet = await this.service.update(id, userId, updatePetProfileSchema.parse(dto));
    if (!pet) throw new NotFoundException('pet not found');
    return pet;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUserId() userId: string, @Param('id') id: string): Promise<void> {
    if (!(await this.service.remove(id, userId))) {
      throw new NotFoundException('pet not found');
    }
  }
}
