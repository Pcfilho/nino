import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { genId } from '@nino/shared';
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { careEvents } from '../../db/schema/care-events';
import { chatConversations, chatMessages } from '../../db/schema/chat';
import { dietPlans } from '../../db/schema/diets';
import { immunizations } from '../../db/schema/immunizations';
import { medicationDoses, medications } from '../../db/schema/medications';
import { petMembers, pets } from '../../db/schema/pets';
import { weightEntries } from '../../db/schema/weights';
import type { ChatRepositoryPort, NewChatMessage, PetHealthContext } from './chat.repository.port';

@Injectable()
export class ChatRepository implements ChatRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  private async memberPet(petId: string, userId: string) {
    const [row] = await this.db.select({ pet: pets }).from(pets)
      .innerJoin(petMembers, and(eq(petMembers.petId, pets.id), eq(petMembers.userId, userId)))
      .where(and(eq(pets.id, petId), isNull(pets.deletedAt))).limit(1);
    return row?.pet ?? null;
  }

  async createConversation(petId: string, userId: string) {
    if (!(await this.memberPet(petId, userId))) return null;
    const [created] = await this.db.insert(chatConversations)
      .values({ id: genId(), petId, userId }).returning();
    return created ?? null;
  }

  async listConversations(petId: string, userId: string) {
    if (!(await this.memberPet(petId, userId))) return null;
    return this.db.select().from(chatConversations)
      .where(and(eq(chatConversations.petId, petId), eq(chatConversations.userId, userId)))
      .orderBy(desc(chatConversations.updatedAt));
  }

  async findConversation(id: string, petId: string, userId: string) {
    const [row] = await this.db.select({ conversation: chatConversations }).from(chatConversations)
      .innerJoin(petMembers, and(eq(petMembers.petId, chatConversations.petId), eq(petMembers.userId, userId)))
      .innerJoin(pets, and(eq(pets.id, chatConversations.petId), isNull(pets.deletedAt)))
      .where(and(eq(chatConversations.id, id), eq(chatConversations.petId, petId), eq(chatConversations.userId, userId)))
      .limit(1);
    return row?.conversation ?? null;
  }

  listMessages(conversationId: string) {
    return this.db.select().from(chatMessages)
      .where(eq(chatMessages.conversationId, conversationId))
      .orderBy(asc(chatMessages.createdAt));
  }

  async createMessage(row: NewChatMessage) {
    const [created] = await this.db.insert(chatMessages).values(row)
      .onConflictDoNothing({ target: [chatMessages.conversationId, chatMessages.turnId, chatMessages.role] })
      .returning();
    if (created) return { message: created, created: true };
    const [existing] = await this.db.select().from(chatMessages).where(and(
      eq(chatMessages.conversationId, row.conversationId),
      eq(chatMessages.turnId, row.turnId),
      eq(chatMessages.role, row.role),
    )).limit(1);
    if (!existing) throw new Error('chat message was not persisted');
    return { message: existing, created: false };
  }

  async createTurnWithinDailyLimit(userMessage: NewChatMessage, assistantMessage: NewChatMessage, userId: string, dailyLimit: number, globalLimit: number) {
    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);
    const resetAt = new Date(startOfUtcDay);
    resetAt.setUTCDate(resetAt.getUTCDate() + 1);

    return this.db.transaction(async (tx) => {
      // Serializa a admissão por tutor, evitando ultrapassar a quota com requests concorrentes.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`drpet:${userId}`}))`);
      // O segundo lock protege o orçamento agregado; a seção é somente count + dois inserts.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(118)`);
      const [existing] = await tx.select().from(chatMessages).where(and(
        eq(chatMessages.conversationId, assistantMessage.conversationId),
        eq(chatMessages.turnId, assistantMessage.turnId),
        eq(chatMessages.role, 'assistant'),
      )).limit(1);
      if (existing) return { message: existing, created: false };

      const [usage] = await tx.select({ count: sql<number>`count(*)::int` }).from(chatMessages)
        .innerJoin(chatConversations, eq(chatConversations.id, chatMessages.conversationId))
        .where(and(eq(chatConversations.userId, userId), eq(chatMessages.role, 'assistant'), gte(chatMessages.createdAt, startOfUtcDay)));
      if ((usage?.count ?? 0) >= dailyLimit) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          code: 'drpet_daily_message_quota_exhausted',
          limit: dailyLimit,
          resetAt: resetAt.toISOString(),
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
      const [globalUsage] = await tx.select({ count: sql<number>`count(*)::int` }).from(chatMessages)
        .where(and(eq(chatMessages.role, 'assistant'), gte(chatMessages.createdAt, startOfUtcDay)));
      if ((globalUsage?.count ?? 0) >= globalLimit) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          code: 'drpet_daily_global_quota_exhausted',
          limit: globalLimit,
          resetAt: resetAt.toISOString(),
        }, HttpStatus.TOO_MANY_REQUESTS);
      }

      await tx.insert(chatMessages).values(userMessage)
        .onConflictDoNothing({ target: [chatMessages.conversationId, chatMessages.turnId, chatMessages.role] });
      const [created] = await tx.insert(chatMessages).values(assistantMessage).returning();
      if (!created) throw new Error('assistant chat message was not persisted');
      return { message: created, created: true };
    });
  }

  async findAssistantForTurn(conversationId: string, turnId: string) {
    const [message] = await this.db.select().from(chatMessages).where(and(
      eq(chatMessages.conversationId, conversationId),
      eq(chatMessages.turnId, turnId),
      eq(chatMessages.role, 'assistant'),
    )).limit(1);
    return message ?? null;
  }

  async updateMessage(id: string, patch: Partial<typeof chatMessages.$inferSelect>) {
    const [updated] = await this.db.update(chatMessages).set(patch).where(eq(chatMessages.id, id)).returning();
    if (!updated) throw new Error('chat message was not found');
    return updated;
  }

  async touchConversation(id: string): Promise<void> {
    await this.db.update(chatConversations).set({ updatedAt: new Date() }).where(eq(chatConversations.id, id));
  }

  async healthContext(petId: string, userId: string): Promise<PetHealthContext | null> {
    const pet = await this.memberPet(petId, userId);
    if (!pet) return null;
    const [vaccines, medicationRows, doseRows, weights, diets, events] = await Promise.all([
      this.db.select({ name: immunizations.name, administeredAt: immunizations.administeredAt, nextDueAt: immunizations.nextDueAt })
        .from(immunizations).where(and(eq(immunizations.petId, petId), isNull(immunizations.deletedAt)))
        .orderBy(desc(immunizations.administeredAt)).limit(20),
      this.db.select({ id: medications.id, name: medications.name, dosage: medications.dosage, active: medications.active })
        .from(medications).where(and(eq(medications.petId, petId), isNull(medications.deletedAt))).limit(20),
      this.db.select({ medicationId: medicationDoses.medicationId, scheduledAt: medicationDoses.scheduledAt, confirmedAt: medicationDoses.confirmedAt, status: medicationDoses.status })
        .from(medicationDoses).innerJoin(medications, eq(medications.id, medicationDoses.medicationId))
        .where(eq(medications.petId, petId)).orderBy(desc(medicationDoses.confirmedAt)).limit(50),
      this.db.select({ weightKg: weightEntries.weightKg, measuredAt: weightEntries.measuredAt })
        .from(weightEntries).where(and(eq(weightEntries.petId, petId), isNull(weightEntries.deletedAt)))
        .orderBy(desc(weightEntries.measuredAt)).limit(20),
      this.db.select({
        foodName: dietPlans.foodName,
        portionAmount: dietPlans.portionAmount,
        portionUnit: dietPlans.portionUnit,
        mealsPerDay: dietPlans.mealsPerDay,
        times: dietPlans.times,
        active: dietPlans.active,
      }).from(dietPlans).where(and(eq(dietPlans.petId, petId), isNull(dietPlans.deletedAt))).limit(20),
      this.db.select({ type: careEvents.type, occurredAt: careEvents.occurredAt }).from(careEvents)
        .where(eq(careEvents.petId, petId)).orderBy(desc(careEvents.occurredAt)).limit(50),
    ]);
    return {
      pet: { name: pet.name, species: pet.species, breed: pet.breed, birthdate: pet.birthdate, sex: pet.sex, neutered: pet.neutered },
      immunizations: vaccines,
      medications: medicationRows.map(({ id, ...medication }) => ({
        ...medication,
        doses: doseRows.filter((dose) => dose.medicationId === id).map(({ medicationId: _, ...dose }) => ({
          ...dose, scheduledAt: dose.scheduledAt.toISOString(), confirmedAt: dose.confirmedAt.toISOString(),
        })),
      })),
      weights: weights.map((weight) => ({ weightKg: Number(weight.weightKg), measuredAt: weight.measuredAt })),
      diets: diets.map((diet) => ({ ...diet, portionAmount: Number(diet.portionAmount) })),
      careEvents: events.map((event) => ({ type: event.type, occurredAt: event.occurredAt.toISOString() })),
    };
  }
}
