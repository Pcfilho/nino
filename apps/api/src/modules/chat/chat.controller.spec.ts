import { NotFoundException } from '@nestjs/common';

import { ChatController } from './chat.controller';
import type { ChatService } from './chat.service';

const userId = '01900000-0000-7000-8000-000000000001';
const petId = '01900000-0000-7000-8000-000000000002';
const conversationId = '01900000-0000-7000-8000-000000000003';

describe('ChatController', () => {
  it('não revela conversa de pet sem membership', async () => {
    const service = { getConversation: jest.fn().mockResolvedValue(null) } as unknown as ChatService;
    const controller = new ChatController(service);

    await expect(controller.get(userId, petId, conversationId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('valida e encaminha mensagem ao service', async () => {
    const message = {
      id: conversationId,
      turnId: userId,
      role: 'assistant' as const,
      content: 'Resposta',
      status: 'completed' as const,
      disclaimer: 'Disclaimer',
      promptVersion: 'drpet-v1',
      modelId: 'claude-test',
      createdAt: '2026-07-20T00:00:00.000Z',
    };
    const service = { sendMessage: jest.fn().mockResolvedValue(message) } as unknown as ChatService;
    const controller = new ChatController(service);

    const input = { clientMessageId: userId, content: 'Dúvida' };
    await expect(controller.send(userId, petId, conversationId, input)).resolves.toEqual(message);
    expect(service.sendMessage).toHaveBeenCalledWith(petId, conversationId, userId, input);
  });
});
