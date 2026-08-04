import type { ChatMessageStatus } from '@nino/shared';

import type { ChatConversationRow, ChatMessageRow } from '../../db/schema/chat';

export interface PetHealthContext {
  pet: {
    name: string;
    species: string;
    breed: string | null;
    birthdate: string | null;
    sex: string | null;
    neutered: boolean | null;
  };
  immunizations: Array<{ name: string; administeredAt: string; nextDueAt: string | null }>;
  medications: Array<{
    name: string;
    dosage: string;
    active: boolean;
    doses: Array<{ scheduledAt: string; confirmedAt: string; status: string }>;
  }>;
  weights: Array<{ weightKg: number; measuredAt: string }>;
  diets: Array<{
    foodName: string;
    portionAmount: number;
    portionUnit: string;
    mealsPerDay: number;
    times: string[];
    active: boolean;
  }>;
  careEvents: Array<{ type: string; occurredAt: string }>;
}

export interface NewChatMessage {
  id: string;
  conversationId: string;
  turnId: string;
  role: 'user' | 'assistant';
  content: string;
  status: ChatMessageStatus;
  disclaimer?: string | null;
  promptVersion?: string | null;
  modelId?: string | null;
}

export interface ChatRepositoryPort {
  createConversation(petId: string, userId: string): Promise<ChatConversationRow | null>;
  listConversations(petId: string, userId: string): Promise<ChatConversationRow[] | null>;
  findConversation(id: string, petId: string, userId: string): Promise<ChatConversationRow | null>;
  listMessages(conversationId: string): Promise<ChatMessageRow[]>;
  createMessage(row: NewChatMessage): Promise<{ message: ChatMessageRow; created: boolean }>;
  createTurnWithinDailyLimit(
    userMessage: NewChatMessage,
    assistantMessage: NewChatMessage,
    userId: string,
    dailyLimit: number,
    globalLimit: number,
  ): Promise<{ message: ChatMessageRow; created: boolean }>;
  findAssistantForTurn(conversationId: string, turnId: string): Promise<ChatMessageRow | null>;
  updateMessage(id: string, patch: Partial<ChatMessageRow>): Promise<ChatMessageRow>;
  touchConversation(id: string): Promise<void>;
  healthContext(petId: string, userId: string): Promise<PetHealthContext | null>;
}

export const CHAT_REPOSITORY = Symbol('CHAT_REPOSITORY');
