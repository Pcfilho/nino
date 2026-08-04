import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';

@Injectable()
export class ChatThrottleGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const userId = req.ninoUserId;
    if (typeof userId === 'string' && userId.length > 0) return `user:${userId}`;
    return super.getTracker(req);
  }

  protected override async throwThrottlingException(
    _context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException({
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      error: 'Too Many Requests',
      code: 'drpet_rate_limit_exceeded',
      limit: detail.limit,
      retryAfterMs: detail.timeToBlockExpire,
    }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
