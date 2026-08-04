import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import type { NinoEvolution } from '@nino/shared';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { NinoEvolutionService } from './nino-evolution.service';

@Controller('pets/:petId/nino-evolution')
export class NinoEvolutionController {
  constructor(private readonly service: NinoEvolutionService) {}

  @Get()
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string
  ): Promise<NinoEvolution> {
    const evolution = await this.service.get(petId, userId);
    if (!evolution) throw new NotFoundException('pet not found');
    return evolution;
  }
}
