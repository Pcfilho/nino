import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DRPET_DISCLAIMER,
  genId,
  type ChatConversation,
  type ChatConversationDetail,
  type ChatMessage,
  type SendChatMessage,
} from '@nino/shared';

import { PromptRegistryService } from '../generation/prompt-registry.service';
import { ENTITLEMENT_PORT, type EntitlementPort } from '../billing/entitlement.port';
import { CHAT_PROVIDER, type ChatCompletion, type ChatProvider } from './chat-provider.port';
import { CHAT_QUEUE, type ChatQueue } from './chat-queue.port';
import { CHAT_REPOSITORY, type ChatRepositoryPort } from './chat.repository.port';

@Injectable()
export class ChatService {
  constructor(
    @Inject(CHAT_REPOSITORY) private readonly repository: ChatRepositoryPort,
    @Inject(CHAT_PROVIDER) private readonly provider: ChatProvider,
    @Inject(CHAT_QUEUE) private readonly queue: ChatQueue,
    @Inject(ENTITLEMENT_PORT) private readonly entitlement: EntitlementPort,
    private readonly prompts: PromptRegistryService,
    private readonly config: ConfigService,
  ) {}

  async createConversation(petId: string, userId: string): Promise<ChatConversation | null> {
    const row = await this.repository.createConversation(petId, userId);
    if (!row) return null;
    const context = await this.repository.healthContext(petId, userId);
    if (!context) return null;
    return this.conversationView(row, context.pet.name);
  }

  async listConversations(petId: string, userId: string): Promise<ChatConversation[] | null> {
    const [rows, context] = await Promise.all([
      this.repository.listConversations(petId, userId),
      this.repository.healthContext(petId, userId),
    ]);
    if (!rows || !context) return null;
    return rows.map((row) => this.conversationView(row, context.pet.name));
  }

  async getConversation(petId: string, conversationId: string, userId: string): Promise<ChatConversationDetail | null> {
    const [row, context] = await Promise.all([
      this.repository.findConversation(conversationId, petId, userId),
      this.repository.healthContext(petId, userId),
    ]);
    if (!row || !context) return null;
    const messages = await this.repository.listMessages(conversationId);
    return { ...this.conversationView(row, context.pet.name), messages: messages.map(this.messageView) };
  }

  async sendMessage(
    petId: string,
    conversationId: string,
    userId: string,
    input: SendChatMessage,
  ): Promise<ChatMessage | null> {
    const conversation = await this.repository.findConversation(conversationId, petId, userId);
    if (!conversation) return null;
    const existing = await this.repository.findAssistantForTurn(conversationId, input.clientMessageId);
    if (existing) return this.messageView(existing);
    if (this.config.get<boolean>('DRPET_KILL_SWITCH', false)) {
      throw new ServiceUnavailableException({ code: 'drpet_kill_switch_enabled' });
    }

    const context = await this.repository.healthContext(petId, userId);
    if (!context) return null;

    const history = await this.repository.listMessages(conversationId);
    const prompt = await this.prompts.resolve('drpet');
    const personaName = `Dr. ${context.pet.name}`;
    const system = `${prompt.content.replaceAll('{{personaName}}', personaName)}\n\nDISCLAIMER OBRIGATÓRIO: ${DRPET_DISCLAIMER}`;

    const assistantResult = await this.repository.createTurnWithinDailyLimit(
      { id: genId(), conversationId, turnId: input.clientMessageId, role: 'user', content: input.content, status: 'completed' },
      {
        id: genId(), conversationId, turnId: input.clientMessageId,
        role: 'assistant', content: '', status: 'queued',
        disclaimer: DRPET_DISCLAIMER, promptVersion: prompt.version,
      },
      userId,
      await this.dailyMessageLimit(userId),
      this.config.get<number>('DRPET_DAILY_GLOBAL_LIMIT', 100),
    );
    const assistant = assistantResult.message;
    if (!assistantResult.created) return this.messageView(assistant);
    await this.repository.touchConversation(conversationId);
    this.queue.enqueue(async () => {
      await this.processMessage(assistant.id, system, context, history, input.content);
    });
    return this.messageView(assistant);
  }

  private async dailyMessageLimit(userId: string): Promise<number> {
    try {
      const isPro = await this.entitlement.isPro(userId);
      return isPro
        ? this.config.get<number>('DRPET_DAILY_MESSAGE_LIMIT_PRO', 30)
        : this.config.get<number>('DRPET_DAILY_MESSAGE_LIMIT_FREE', 3);
    } catch {
      // Cost guardrail: an unavailable entitlement store must never grant a paid quota.
      return this.config.get<number>('DRPET_DAILY_MESSAGE_LIMIT_FREE', 3);
    }
  }

  private async processMessage(
    assistantId: string,
    system: string,
    context: object,
    history: Array<{ role: 'user' | 'assistant'; content: string; status: string }>,
    userMessage: string,
  ): Promise<void> {
    await this.repository.updateMessage(assistantId, { status: 'processing' });
    try {
      const completion = await this.provider.complete({
        system,
        healthContext: JSON.stringify(context),
        messages: [
          ...history
            .filter((message) => message.status === 'completed')
            .slice(-20)
            .map(({ role, content }) => ({ role, content })),
          { role: 'user', content: userMessage },
        ],
      });
      await this.repository.updateMessage(assistantId, {
        content: completion.content,
        status: 'completed',
        modelId: completion.modelId,
        inputTokens: completion.usage.inputTokens,
        outputTokens: completion.usage.outputTokens,
        thinkingTokens: completion.usage.thinkingTokens,
        cachedTokens: completion.usage.cachedTokens,
        totalCostUsd: this.costUsd(completion.usage).toFixed(6),
      });
    } catch {
      await this.repository.updateMessage(assistantId, { status: 'failed' });
    }
  }

  private costUsd(usage: ChatCompletion['usage']): number {
    const uncachedInputTokens = Math.max(0, usage.inputTokens - usage.cachedTokens);
    return (uncachedInputTokens * this.config.get<number>('DRPET_INPUT_COST_USD_PER_MILLION', 0.5)
      + usage.cachedTokens * this.config.get<number>('DRPET_CACHED_INPUT_COST_USD_PER_MILLION', 0.05)
      + usage.outputTokens * this.config.get<number>('DRPET_OUTPUT_COST_USD_PER_MILLION', 3)) / 1_000_000;
  }

  private conversationView(row: { id: string; petId: string; createdAt: Date; updatedAt: Date }, petName: string): ChatConversation {
    return { id: row.id, petId: row.petId, personaName: `Dr. ${petName}`, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
  }

  private messageView(row: { id: string; turnId: string; role: 'user' | 'assistant'; content: string; status: ChatMessage['status']; disclaimer: string | null; promptVersion: string | null; modelId: string | null; createdAt: Date }): ChatMessage {
    return {
      id: row.id, turnId: row.turnId, role: row.role, content: row.content, status: row.status,
      disclaimer: row.disclaimer, promptVersion: row.promptVersion, modelId: row.modelId,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
