import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { createPetHealthExportSchema, type PetHealthExportLink } from '@nino/shared';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { SkipThrottle, Throttle } from '@nestjs/throttler';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { Public } from '../../auth/public.decorator';
import { renderPetCardHtml, renderPetCardPdf } from './pet-health-export.presenter';
import { PetHealthExportService } from './pet-health-export.service';
import { PetHealthExportThrottleGuard } from './pet-health-export-throttle.guard';

class CreatePetHealthExportDto extends createZodDto(createPetHealthExportSchema) {}

@Controller()
export class PetHealthExportController {
  constructor(private readonly service: PetHealthExportService) {}

  @Post('pets/:petId/health-export')
  async create(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Body() input: CreatePetHealthExportDto
  ): Promise<PetHealthExportLink> {
    const link = await this.service.create(petId, userId, createPetHealthExportSchema.parse(input));
    if (!link) throw new NotFoundException('pet not found');
    return link;
  }

  @Delete('pets/:petId/health-export/:linkId')
  @HttpCode(204)
  async revoke(
    @CurrentUserId() userId: string,
    @Param('petId') petId: string,
    @Param('linkId') linkId: string
  ): Promise<void> {
    if (!(await this.service.revoke(petId, linkId, userId))) {
      throw new NotFoundException('share link not found');
    }
  }

  @Public()
  @Get('pet-card/:token.pdf')
  @SkipThrottle({ generation: true, drpet: true })
  @Throttle({ public: { limit: 30, ttl: 60_000 } })
  @UseGuards(PetHealthExportThrottleGuard)
  async pdf(@Param('token') token: string, @Res() response: Response) {
    const summary = await this.service.resolve(token);
    if (!summary) throw new NotFoundException('share link not found or expired');
    const pdf = await renderPetCardPdf(summary);
    response
      .type('application/pdf')
      .setHeader('X-Robots-Tag', 'noindex, nofollow')
      .setHeader('Cache-Control', 'private, no-store')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="carteira-${summary.pet.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf"`
      )
      .send(Buffer.from(pdf));
  }

  @Public()
  @Get('pet-card/:token')
  @SkipThrottle({ generation: true, drpet: true })
  @Throttle({ public: { limit: 30, ttl: 60_000 } })
  @UseGuards(PetHealthExportThrottleGuard)
  async publicCard(@Param('token') token: string, @Res() response: Response) {
    const summary = await this.service.resolve(token);
    if (!summary) throw new NotFoundException('share link not found or expired');
    response
      .type('html')
      .setHeader('X-Robots-Tag', 'noindex, nofollow')
      .setHeader('Cache-Control', 'private, no-store')
      .send(renderPetCardHtml(summary));
  }
}
