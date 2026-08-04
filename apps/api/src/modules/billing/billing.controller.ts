import { Body, Controller, Get, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { Public } from '../../auth/public.decorator';
import { EntitlementService, type RevenueCatEvent } from './entitlement.service';

const revenueCatWebhookSchema = z.object({
  event: z.object({
    id: z.string().min(1),
    type: z.string().min(1),
    app_user_id: z.string().min(1),
    original_app_user_id: z.string().min(1).optional(),
    aliases: z.array(z.string().min(1)).optional(),
    entitlement_ids: z.array(z.string().min(1)).optional(),
    expiration_at_ms: z.number().int().positive().nullable().optional(),
    event_timestamp_ms: z.number().int().positive(),
  }),
});
class RevenueCatWebhookDto extends createZodDto(revenueCatWebhookSchema) {}

function equalSecret(actual: string | undefined, expected: string | undefined) {
  if (!actual || !expected) return false;
  const a = Buffer.from(actual); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Controller('billing')
export class BillingController {
  constructor(private readonly entitlement: EntitlementService, private readonly config: ConfigService) {}

  @Get('entitlement')
  async current(@CurrentUserId() userId: string) { return { entitlement: 'pro', isPro: await this.entitlement.isPro(userId) }; }

  @Post('webhooks/revenuecat')
  @Public()
  @HttpCode(200)
  async revenueCat(@Headers('authorization') authorization: string | undefined, @Body() body: RevenueCatWebhookDto) {
    if (!equalSecret(authorization, this.config.get<string>('REVENUECAT_WEBHOOK_AUTHORIZATION'))) {
      throw new UnauthorizedException('invalid RevenueCat webhook authorization');
    }
    await this.entitlement.applyRevenueCatEvent(revenueCatWebhookSchema.parse(body).event as RevenueCatEvent);
    return { received: true };
  }
}
