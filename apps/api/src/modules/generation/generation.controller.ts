import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, UseFilters, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import {
  enqueueGenerationSchema,
  generationPetIdentitySchema,
  isPetDetected,
  petSchema,
  generationClientEventSchema,
  setRatingSchema,
  submitRatingSchema,
  type GenerationJobView,
  type GenerationPetIdentity,
  type RatingView,
  type SetRatingView,
} from '@nino/shared';

import { AppCheckGuard } from './app-check.guard';
import { AppInstanceId } from './app-instance.decorator';
import { GenerationService } from './generation.service';
import { GenerationForceThrottleGuard } from './generation-force-throttle.guard';
import { GenerationThrottleGuard } from './generation-throttle.guard';
import { RatingService } from './rating.service';
import { CurrentUserId } from '../../auth/current-user.decorator';
import { Public } from '../../auth/public.decorator';
import { GenerationExceptionFilter } from './generation-exception.filter';

// DTO = contrato Zod do @nino/shared (validado pelo ZodValidationPipe global).
class EnqueueGenerationDto extends createZodDto(enqueueGenerationSchema) {}
class SubmitRatingDto extends createZodDto(submitRatingSchema) {}
class GenerationClientEventDto extends createZodDto(generationClientEventSchema) {}
class SetRatingDto extends createZodDto(setRatingSchema) {}

@Controller('generation')
@Public()
@SkipThrottle({ drpet: true })
@UseFilters(GenerationExceptionFilter)
export class GenerationController {
  constructor(
    private readonly service: GenerationService,
    private readonly ratingService: RatingService,
  ) {}

  // Hook anônimo (será @Public() quando o Clerk guard entrar). 202 + jobId na hora.
  @Post()
  @HttpCode(202)
  // #510: o atalho de teste vai PRIMEIRO — precisa decidir antes do App Check e do throttle real,
  // porque o ponto dele é forçar o 429 sem exigir um token válido nem esperar o burst de verdade.
  // Enquanto `GENERATION_TEST_HOOKS_ENABLED` está desligado (produção sempre), este guard é um
  // no-op puro (ver o comentário no arquivo do guard).
  @UseGuards(GenerationForceThrottleGuard, AppCheckGuard, GenerationThrottleGuard)
  async enqueue(
    @Body() dto: EnqueueGenerationDto,
    @CurrentUserId() userId?: string,
    @AppInstanceId() appInstanceId?: string,
  ) {
    // dto já foi validado pelo ZodValidationPipe; o parse aqui só recupera o tipo inferido
    // (createZodDto + zod4 não propaga os campos no tipo da classe).
    const job = await this.service.enqueue(enqueueGenerationSchema.parse(dto), userId, appInstanceId);
    return { jobId: job.id, status: job.status };
  }

  @Post(':id/events')
  @HttpCode(204)
  @Throttle({ generation: { limit: 20, ttl: 60_000 } })
  @UseGuards(AppCheckGuard, GenerationThrottleGuard)
  async clientEvent(
    @Param('id') id: string,
    @Body() dto: GenerationClientEventDto,
    @CurrentUserId() userId?: string,
  ): Promise<void> {
    if (!(await this.service.trackClientEvent(id, generationClientEventSchema.parse(dto), userId))) {
      throw new NotFoundException('job not found');
    }
  }

  @Get(':id')
  async poll(@Param('id') id: string): Promise<GenerationJobView> {
    const job = await this.service.getView(id);
    if (!job) throw new NotFoundException('job not found');
    return {
      id: job.id,
      status: job.status as GenerationJobView['status'],
      portraitUrl: job.result?.portraitUrl ?? null,
      portraits: job.result?.portraits ?? null,
      error: job.error ?? null,
      identity: job.status === 'done' ? extractIdentity(job.result?.schema) : null,
      ...(job.stage ? { stage: job.stage } : {}),
      ...(job.status === 'failed' && job.failureRequestId
        ? { requestId: job.failureRequestId }
        : {}),
    };
  }

  @Post(':id/rating')
  @HttpCode(201)
  @Throttle({ generation: { limit: 20, ttl: 60_000 } })
  @UseGuards(AppCheckGuard, GenerationThrottleGuard)
  async rate(
    @Param('id') id: string,
    @Body() dto: SubmitRatingDto,
    @CurrentUserId() userId?: string,
  ): Promise<RatingView> {
    const job = await this.service.get(id);
    if (!job) throw new NotFoundException('job not found');
    const rating = submitRatingSchema.parse(dto);
    const ownsJob = Boolean(
      (userId && job.requestedBy === userId) ||
      (rating.anonSessionId && job.anonSessionId === rating.anonSessionId),
    );
    if (!ownsJob) throw new NotFoundException('job not found');
    return this.ratingService.submit(id, rating, userId);
  }

  @Post(':id/set-rating')
  @HttpCode(201)
  @Throttle({ generation: { limit: 20, ttl: 60_000 } })
  @UseGuards(AppCheckGuard, GenerationThrottleGuard)
  async setRate(
    @Param('id') id: string,
    @Body() dto: SetRatingDto,
    @CurrentUserId() userId?: string,
  ): Promise<SetRatingView> {
    const input = setRatingSchema.parse(dto);
    const job = await this.service.get(id);
    const ownsJob = Boolean(
      (userId && job?.requestedBy === userId) ||
      (input.anonSessionId && job?.anonSessionId === input.anonSessionId),
    );
    if (!job || job.mode !== 'set' || !ownsJob) {
      throw new NotFoundException('job not found');
    }
    return this.ratingService.submitSet(id, input, userId);
  }
}

function extractIdentity(value: unknown): GenerationPetIdentity | null {
  if (!value || typeof value !== 'object') return null;
  const parsed = petSchema.safeParse(value);
  if (!parsed.success || !isPetDetected(parsed.data) || !parsed.data.species) return null;
  return generationPetIdentitySchema.parse(parsed.data);
}
