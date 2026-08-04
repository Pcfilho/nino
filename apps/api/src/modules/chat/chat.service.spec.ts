import { DRPET_DISCLAIMER } from '@nino/shared';
import type { ConfigService } from '@nestjs/config';

import type { PromptRegistryService } from '../generation/prompt-registry.service';
import type { EntitlementPort } from '../billing/entitlement.port';
import type { ChatProvider } from './chat-provider.port';
import type { ChatQueue } from './chat-queue.port';
import type { ChatRepositoryPort } from './chat.repository.port';
import { ChatService } from './chat.service';

const userId = '01900000-0000-7000-8000-000000000001';
const petId = '01900000-0000-7000-8000-000000000002';
const conversationId = '01900000-0000-7000-8000-000000000003';

describe('ChatService', () => {
  it('ancora a resposta nos logs e persiste o disclaimer fixo', async () => {
    const repository = {
      findConversation: jest.fn().mockResolvedValue({
        id: conversationId, petId, userId, createdAt: new Date('2026-07-20T00:00:00Z'), updatedAt: new Date('2026-07-20T00:00:00Z'),
      }),
      healthContext: jest.fn().mockResolvedValue({
        pet: { name: 'Nino', species: 'dog', breed: 'vira-lata', birthdate: null, sex: 'male', neutered: true },
        immunizations: [{ name: 'V10', administeredAt: '2026-06-01', nextDueAt: '2027-06-01' }],
        medications: [{ name: 'Antibiótico', dosage: '1 comprimido', active: true, doses: [] }],
        weights: [{ weightKg: 12.4, measuredAt: '2026-07-01' }],
        diets: [{ foodName: 'Ração', portionAmount: 80, portionUnit: 'g', mealsPerDay: 2, times: ['08:00', '20:00'], active: true }],
        careEvents: [{ type: 'diet_logged', occurredAt: '2026-07-10T00:00:00.000Z' }],
      }),
      listMessages: jest.fn().mockResolvedValue([]),
      findAssistantForTurn: jest.fn().mockResolvedValue(null),
      createTurnWithinDailyLimit: jest.fn().mockImplementation(async (_userMessage, assistantMessage) => ({
        created: true,
        message: {
          disclaimer: null, promptVersion: null, modelId: null, ...assistantMessage,
          createdAt: new Date('2026-07-20T00:00:01Z'),
        },
      })),
      updateMessage: jest.fn().mockImplementation(async (id, patch) => ({ id, ...patch })),
      touchConversation: jest.fn().mockResolvedValue(undefined),
    } as unknown as ChatRepositoryPort;
    const provider = { complete: jest.fn().mockResolvedValue({
      content: 'Observe e procure um vet se piorar.', modelId: 'claude-test',
      usage: { inputTokens: 120, outputTokens: 40, thinkingTokens: 5, cachedTokens: 20 },
    }) } as ChatProvider;
    const prompts = { resolve: jest.fn().mockResolvedValue({ key: 'drpet', version: 'drpet-db-v2', content: 'Você é {{personaName}}.', source: 'database' }) } as unknown as PromptRegistryService;
    let queuedTask: (() => Promise<void>) | undefined;
    const queue = { enqueue: (task) => { queuedTask = task; } } as ChatQueue;

    const config = {
      get: jest.fn((key: string, fallback: unknown) => ({
        DRPET_KILL_SWITCH: false,
        DRPET_DAILY_MESSAGE_LIMIT_FREE: 3,
        DRPET_DAILY_MESSAGE_LIMIT_PRO: 30,
        DRPET_DAILY_GLOBAL_LIMIT: 100,
        DRPET_INPUT_COST_USD_PER_MILLION: 1,
        DRPET_OUTPUT_COST_USD_PER_MILLION: 5,
      }[key] ?? fallback)),
    } as unknown as ConfigService;
    const entitlement = { isPro: jest.fn().mockResolvedValue(false) };
    const result = await new ChatService(repository, provider, queue, entitlement, prompts, config).sendMessage(
      petId, conversationId, userId, { clientMessageId: userId, content: 'Ele está abatido?' },
    );

    expect(result).toMatchObject({ role: 'assistant', status: 'queued', disclaimer: DRPET_DISCLAIMER });
    await queuedTask?.();

    expect(provider.complete).toHaveBeenCalledWith(expect.objectContaining({
      system: expect.stringContaining('Dr. Nino'),
      healthContext: expect.stringContaining('"weightKg":12.4'),
      messages: [expect.objectContaining({ role: 'user', content: 'Ele está abatido?' })],
    }));
    expect(repository.createTurnWithinDailyLimit).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'user', content: 'Ele está abatido?' }),
      expect.objectContaining({ role: 'assistant', status: 'queued', promptVersion: 'drpet-db-v2', disclaimer: DRPET_DISCLAIMER }),
      userId,
      3,
      100,
    );
    expect(entitlement.isPro).toHaveBeenCalledWith(userId);
    expect(repository.updateMessage).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
      status: 'completed', modelId: 'claude-test', inputTokens: 120, outputTokens: 40,
      thinkingTokens: 5, cachedTokens: 20, totalCostUsd: '0.000301',
    }));
  });

  it('não cria conversa quando o tutor não é membro do pet', async () => {
    const repository = { createConversation: jest.fn().mockResolvedValue(null) } as unknown as ChatRepositoryPort;
    const service = new ChatService(repository, {} as ChatProvider, {} as ChatQueue, {} as EntitlementPort, {} as PromptRegistryService, {} as ConfigService);

    await expect(service.createConversation(petId, userId)).resolves.toBeNull();
  });

  it('reutiliza o turno em retry com o mesmo clientMessageId', async () => {
    const assistant = {
      id: conversationId, conversationId, turnId: userId, role: 'assistant' as const,
      content: '', status: 'queued' as const, disclaimer: DRPET_DISCLAIMER,
      promptVersion: 'drpet-v1', modelId: null,
      createdAt: new Date('2026-07-20T00:00:00Z'),
    };
    const repository = {
      findConversation: jest.fn().mockResolvedValue({ id: conversationId }),
      healthContext: jest.fn().mockResolvedValue({ pet: { name: 'Nino' } }),
      findAssistantForTurn: jest.fn().mockResolvedValue(assistant),
      createMessage: jest.fn(),
    } as unknown as ChatRepositoryPort;
    const provider = { complete: jest.fn() } as unknown as ChatProvider;
    const service = new ChatService(repository, provider, { enqueue: jest.fn() }, {} as EntitlementPort, {} as PromptRegistryService, {} as ConfigService);

    await expect(service.sendMessage(petId, conversationId, userId, {
      clientMessageId: userId,
      content: 'Retry',
    })).resolves.toMatchObject({ turnId: userId, status: 'queued' });
    expect(repository.createMessage).not.toHaveBeenCalled();
    expect(provider.complete).not.toHaveBeenCalled();
  });

  it('usa o teto Pro quando o entitlement server-side está ativo', async () => {
    const service = new ChatService(
      {} as ChatRepositoryPort,
      {} as ChatProvider,
      {} as ChatQueue,
      { isPro: jest.fn().mockResolvedValue(true) },
      {} as PromptRegistryService,
      { get: jest.fn((key: string) => ({ DRPET_DAILY_MESSAGE_LIMIT_FREE: 3, DRPET_DAILY_MESSAGE_LIMIT_PRO: 30 }[key])) } as unknown as ConfigService,
    );

    await expect((service as unknown as { dailyMessageLimit(userId: string): Promise<number> }).dailyMessageLimit(userId)).resolves.toBe(30);
  });

  it('falha para o teto Free quando o entitlement está indisponível', async () => {
    const service = new ChatService(
      {} as ChatRepositoryPort,
      {} as ChatProvider,
      {} as ChatQueue,
      { isPro: jest.fn().mockRejectedValue(new Error('billing unavailable')) },
      {} as PromptRegistryService,
      { get: jest.fn((key: string) => ({ DRPET_DAILY_MESSAGE_LIMIT_FREE: 3, DRPET_DAILY_MESSAGE_LIMIT_PRO: 30 }[key])) } as unknown as ConfigService,
    );

    await expect((service as unknown as { dailyMessageLimit(userId: string): Promise<number> }).dailyMessageLimit(userId)).resolves.toBe(3);
  });
});
