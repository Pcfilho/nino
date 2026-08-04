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
    // V1 vende apenas assinatura Pro. SKU vitalício exige política explícita para expiresAt nulo.
    const [row] = await this.db.select({ userId: userEntitlements.userId }).from(userEntitlements)
      .where(and(eq(userEntitlements.userId, userId), eq(userEntitlements.entitlement, PRO_ENTITLEMENT),
        inArray(userEntitlements.status, ['active', 'cancelled']), gt(userEntitlements.expiresAt, new Date())))
      .limit(1);
    return row != null;
  }

  async applyRevenueCatEvent(event: RevenueCatEvent): Promise<void> {
    // A transação devolve QUEM foi tocado e COM QUE STATUS — não `void` — porque o set completo
    // Pro (#111) precisa disparar DEPOIS do commit, nunca de dentro dela: `enqueueFullExpressionSets`
    // abre a PRÓPRIA transação (lock consigo mesmo por tutor + o lock global 117), e encadear as
    // duas manteria o webhook inteiro preso ao lote de geração que ele mesmo disparou.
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
      // RevenueCat marks entitlement_ids as optional. A revocation without it may still revoke
      // an existing Pro cache entry, while a grant always requires an explicit Pro entitlement.
      if (!hasProEntitlement && !(isRevocation && existing)) return null;

      const status = isRevocation ? (event.type === 'REFUND' ? 'refunded' : 'expired')
        : event.type === 'CANCELLATION' ? 'cancelled'
        : ACTIVE_EVENTS.has(event.type) ? 'active' : null;
      // Unknown event types must not grant access. They remain retryable after a supported mapping.
      if (!status) return null;

      const [delivery] = await tx.insert(revenueCatEvents).values({ id: genId(), eventId: event.id })
        .onConflictDoNothing({ target: revenueCatEvents.eventId }).returning({ eventId: revenueCatEvents.eventId });
      // Reentrega do MESMO event.id (RevenueCat garante at-least-once): a entitlement já foi
      // aplicada na primeira passagem, e disparar o set completo de novo aqui pagaria a mesma
      // assinatura duas vezes. É a cerca de dinheiro desta função — sem ela, o gate de idempotência
      // do set completo dependeria SÓ da dedupe por pet do repositório.
      if (!delivery) return null;

      const expiresAt = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;
      const eventAt = new Date(event.event_timestamp_ms);
      await tx.insert(userEntitlements).values({ userId: user.id, entitlement: PRO_ENTITLEMENT, source: 'revenuecat', status, expiresAt, rcCustomerId: event.app_user_id, lastEventAt: eventAt, updatedAt: new Date() })
        .onConflictDoUpdate({ target: userEntitlements.userId, set: { source: 'revenuecat', status, expiresAt, rcCustomerId: event.app_user_id, lastEventAt: eventAt, updatedAt: new Date() }, where: lte(userEntitlements.lastEventAt, eventAt) });
      return { userId: user.id, status };
    });

    // Só `active` dispara: é o único status que significa "este tutor tem Pro agora" —
    // `cancelled`/`expired`/`refunded` nunca devem gerar custo novo. `enqueueFullExpressionSets` é
    // idempotente por pet (repositório), então uma RENOVAÇÃO subsequente do mesmo tutor não gera um
    // segundo set para um pet que já tem um; ela só preenche pet NOVO sem set ainda.
    if (outcome?.status === 'active') {
      try {
        await this.generation.enqueueFullExpressionSets(outcome.userId);
      } catch (error) {
        // Best-effort de propósito: o entitlement JÁ foi persistido (é o que importa para o
        // acesso do tutor), e o webhook não pode devolver erro para o RevenueCat só porque o lote
        // de imagem falhou — isso reenviaria o MESMO evento e, sem a cerca do `delivery` acima,
        // tentaria pagar de novo. A falha fica só no log.
        this.logger.error(
          { err: error, userId: outcome.userId },
          'set completo Pro falhou ao enfileirar após entitlement confirmado (#111)',
        );
      }
    }
  }
}
