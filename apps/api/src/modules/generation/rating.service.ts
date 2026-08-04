import { Injectable } from '@nestjs/common';
import { genId, type RatingView, type SetRating, type SetRatingView, type SubmitRating } from '@nino/shared';

import { RatingRepository } from './rating.repository';
import { GenerationAnalyticsService } from './generation-analytics.service';

@Injectable()
export class RatingService {
  constructor(
    private readonly repo: RatingRepository,
    private readonly analytics: GenerationAnalyticsService,
  ) {}

  async submit(jobId: string, dto: SubmitRating, userId?: string): Promise<RatingView> {
    if (!userId && !dto.anonSessionId) throw new Error('rating identity is required');
    const id = genId();
    await this.repo.create({
      id,
      jobId,
      expression: dto.expression,
      verdict: dto.verdict,
      tags: dto.tags,
      note: dto.note ?? null,
      anonSessionId: dto.anonSessionId,
    });
    this.analytics.track({ userId, anonSessionId: dto.anonSessionId }, 'rating_submitted', {
      generation_job_id: jobId,
      expression: dto.expression,
      verdict: dto.verdict,
      likeness_passed: dto.verdict === 'legal',
    });
    return { id, jobId, expression: dto.expression, verdict: dto.verdict, tags: dto.tags };
  }

  async submitSet(jobId: string, dto: SetRating, userId?: string): Promise<SetRatingView> {
    const saved = await this.repo.upsertSet({
      id: genId(),
      jobId,
      samePet: dto.samePet,
      anonSessionId: dto.anonSessionId ?? null,
    });
    this.analytics.track({ userId, anonSessionId: dto.anonSessionId }, 'set_rating_submitted', {
      generation_job_id: jobId,
      same_pet: dto.samePet,
    });
    return { id: saved.id, jobId, samePet: saved.samePet };
  }
}
