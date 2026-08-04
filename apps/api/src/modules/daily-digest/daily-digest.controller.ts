import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { dailyDigestQuerySchema, type DailyDigest } from '@nino/shared';
import { createZodDto } from 'nestjs-zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { DailyDigestService } from './daily-digest.service';

class DailyDigestQueryDto extends createZodDto(dailyDigestQuerySchema) {}

@Controller('pets/:petId/daily-digest')
export class DailyDigestController {
  constructor(private readonly service: DailyDigestService) {}

  @Get()
  async get(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Query() query: DailyDigestQueryDto
  ): Promise<DailyDigest> {
    const parsed = dailyDigestQuerySchema.parse(query);
    const digest = await this.service.get(
      petId,
      userId,
      parsed.date,
      parsed.timezoneOffsetMinutes
    );
    if (!digest) throw new NotFoundException('pet not found');
    return digest;
  }
}
