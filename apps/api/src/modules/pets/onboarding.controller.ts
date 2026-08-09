import { BadRequestException, Body, Controller, HttpCode, Logger, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  signupMiniSetRequestSchema,
  type SignupMiniSetRequest,
  type SignupMiniSetResponse,
} from '@nino/shared';

import { GenerationService } from '../generation/generation.service';
import { CurrentUserId } from '../../auth/current-user.decorator';
import { UsersRepository } from './users.repository';

@Controller('onboarding')
export class OnboardingController {
  private readonly logger = new Logger(OnboardingController.name);
  constructor(
    private readonly users: UsersRepository,
    private readonly generation: GenerationService,
  ) {}

  @Post('signup-mini-set')
  @HttpCode(202)
  @UseGuards(ThrottlerGuard)
  @Throttle({ public: { limit: 10, ttl: 60_000 } })
  async signupMiniSet(
    @Body() body: SignupMiniSetRequest | undefined,
    @CurrentUserId() userId?: string,
  ): Promise<SignupMiniSetResponse> {
    if (!userId) return { enqueued: 0, alreadyEvaluated: true, reclaimed: 0 };
    const parsed = signupMiniSetRequestSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException('corpo inválido para signup-mini-set');
    const { anonSessionId } = parsed.data;

    const reclaimed = anonSessionId
      ? await this.generation.reclaimAnonymousSession(userId, anonSessionId)
      : 0;

    try {
      await this.generation.adoptAnonymousPortrait(userId);
    } catch (error) {
      this.logger.warn(
        { err: error, userId },
        'adoção do retrato anônimo falhou: o pet segue sem avatar até a próxima passagem',
      );
    }

    const evaluatedAt = await this.users.consumeSignupMiniSetEvaluation(userId);
    if (!evaluatedAt) {
      return { enqueued: 0, alreadyEvaluated: true, reclaimed };
    }

    let jobs: Awaited<ReturnType<GenerationService['enqueueSignupMiniSets']>>['jobs'];
    let skipReason: Awaited<ReturnType<GenerationService['enqueueSignupMiniSets']>>['skipReason'] = null;
    try {
      if (!(await this.generation.hasPetEligibleForSignupMiniSet(userId))) {
        await this.releaseQuietly(userId, evaluatedAt);
        return { enqueued: 0, alreadyEvaluated: false, reclaimed, reason: 'no_eligible_pet' };
      }

      const result = await this.generation.enqueueSignupMiniSets(userId);
      jobs = result.jobs;
      skipReason = result.skipReason;
    } catch (error) {
      await this.releaseQuietly(userId, evaluatedAt);
      throw error;
    }

    if (jobs.length === 0) {
      await this.releaseQuietly(userId, evaluatedAt);
    }
    return {
      enqueued: jobs.length,
      alreadyEvaluated: false,
      reclaimed,
      ...(jobs.length === 0 && skipReason ? { reason: skipReason } : {}),
    };
  }

  private async releaseQuietly(userId: string, evaluatedAt: Date): Promise<void> {
    try {
      if (!(await this.users.releaseSignupMiniSetEvaluation(userId, evaluatedAt))) {
        this.logger.warn(
          { userId },
          'devolução do marcador de mini-set não casou nenhuma linha: presente de signup perdido',
        );
      }
    } catch (error) {
      this.logger.error(
        { err: error, userId },
        'devolução do marcador de mini-set falhou: presente de signup perdido para este tutor',
      );
    }
  }
}
