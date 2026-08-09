import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, inArray, lte } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { revenueCatEvents, userEntitlements } from '../../db/schema/entitlements';
import { users } from '../../db/schema/users';
import { genId } from '@nino/shared';
import { GenerationService } from '../generation/generation.service';

const PRO_ENTITLEMENT = 'pro';
const REVOCATION_EVENTS = new Set(['EXPIRATION', 'REFUND']);
const ACTIVE_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_EXTENDED',
  'REFUND_REVERSED',
]);

export interface RevenueCatEvent {
  id: string;
  type: string;
  app_user_id: string;
  original_app_user_id?: string;
  aliases?: string[];
  entitlement_ids?: string[];
  expiration_at_ms?: number | null;
  event_timestamp_ms: number;
}

@Injectable()
export class EntitlementService {
  private readonly logger = new Logger(EntitlementService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly generation: GenerationService,
  ) {}

  async isPro(userId: string): Promise<boolean> {
    const [row] = await this.db.select({ userId: userEntitlements.userId }).from(userEntitlements)
      .where(and(eq(userEntitlements.userId, userId), eq(userEntitlements.entitlement, PRO_ENTITLEMENT),
        inArray(userEntitlements.status, ['active', 'cancelled']), gt(userEntitlements.expiresAt, new Date())))
      .limit(1);
    return row != null;
  }

  async applyRevenueCatEvent(event: RevenueCatEvent): Promise<void> {
    const outcome = await this.db.transaction(async (tx) => {
      const ids = [...new Set([event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])].filter(Boolean))] as string[];
      let user: { id: string } | undefined;
      for (const clerkUserId of ids) {
        [user] = await tx.select({ id: users.id }).from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
        if (user) break;
      }
      if (!user) return null;

      const isRevocation = REVOCATION_EVENTS.has(event.type);
      const hasProEntitlement = (event.entitlement_ids ?? []).includes(PRO_ENTITLEMENT);
      const [existing] = await tx.select({ userId: userEntitlements.userId }).from(userEntitlements)
        .where(and(eq(userEntitlements.userId, user.id), eq(userEntitlements.entitlement, PRO_ENTITLEMENT)))
        .limit(1);
      if (!hasProEntitlement && !(isRevocation && existing)) return null;

      const status = isRevocation ? (event.type === 'REFUND' ? 'refunded' : 'expired')
        : event.type === 'CANCELLATION' ? 'cancelled'
        : ACTIVE_EVENTS.has(event.type) ? 'active' : null;
      if (!status) return null;

      const [delivery] = await tx.insert(revenueCatEvents).values({ id: genId(), eventId: event.id })
        .onConflictDoNothing({ target: revenueCatEvents.eventId }).returning({ eventId: revenueCatEvents.eventId });
      if (!delivery) return null;

      const expiresAt = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;
      const eventAt = new Date(event.event_timestamp_ms);
      await tx.insert(userEntitlements).values({ userId: user.id, entitlement: PRO_ENTITLEMENT, source: 'revenuecat', status, expiresAt, rcCustomerId: event.app_user_id, lastEventAt: eventAt, updatedAt: new Date() })
        .onConflictDoUpdate({ target: userEntitlements.userId, set: { source: 'revenuecat', status, expiresAt, rcCustomerId: event.app_user_id, lastEventAt: eventAt, updatedAt: new Date() }, where: lte(userEntitlements.lastEventAt, eventAt) });
      return { userId: user.id, status };
    });

    if (outcome?.status === 'active') {
      try {
        await this.generation.enqueueFullExpressionSets(outcome.userId);
      } catch (error) {
        this.logger.error(
          { err: error, userId: outcome.userId },
          'set completo Pro falhou ao enfileirar após entitlement confirmado (#111)',
        );
      }
    }
  }
}
