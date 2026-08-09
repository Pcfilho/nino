import { BadRequestException, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class GenerationThrottleGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const userId = req.ninoUserId;
    if (typeof userId === 'string' && userId.length > 0) return `user:${userId}`;
    const appInstance = req.appCheckInstanceId;
    if (typeof appInstance === 'string' && appInstance.length > 0) return `app:${appInstance}`;
    const body = req.body as { anonSessionId?: unknown } | undefined;
    if (typeof body?.anonSessionId !== 'string' || body.anonSessionId.length === 0) {
      throw new BadRequestException('anonSessionId is required');
    }
    return `anon:${body.anonSessionId}`;
  }
}
