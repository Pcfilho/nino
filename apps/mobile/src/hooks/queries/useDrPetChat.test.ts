import type { ChatConversationDetail, ChatMessage } from '@nino/shared';

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, getToken: async () => null }),
}));

import { MAX_POLL_WAIT_MS, nextPendingSince, POLL_INTERVAL_MS, pollIntervalFor, type PendingSince } from './useDrPetChat';


function message(overrides: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'role' | 'status'>): ChatMessage {
  return {
    turnId: 'turn-1',
    content: '',
    disclaimer: null,
    promptVersion: null,
    modelId: null,
    createdAt: '2026-07-20T00:00:00.000Z',
    ...overrides,
  };
}

function conversationWithLastMessage(last: ChatMessage): ChatConversationDetail {
  return {
    id: 'conv-1',
    petId: 'pet-1',
    personaName: 'Dr. Rex',
    createdAt: '2026-07-20T00:00:00.000Z',
    updatedAt: '2026-07-20T00:00:00.000Z',
    messages: [message({ id: 'user-1', role: 'user', status: 'completed', content: 'Oi' }), last],
  };
}

describe('nextPendingSince + pollIntervalFor — poll da mensagem pendente (#208 round 2, Sherlock)', () => {
  it('mensagem sem resposta pendente não polla', () => {
    const conversation = conversationWithLastMessage(
      message({ id: 'assistant-1', role: 'assistant', status: 'completed', content: 'Isso pode ser...' }),
    );

    const pendingSince = nextPendingSince(conversation, null, 0);

    expect(pendingSince).toBeNull();
    expect(pollIntervalFor(pendingSince, 0)).toBe(false);
  });

  it('mensagem pendente polla a cada POLL_INTERVAL_MS até estourar MAX_POLL_WAIT_MS', () => {
    const conversationA = conversationWithLastMessage(message({ id: 'assistant-A', role: 'assistant', status: 'processing' }));

    let pendingSince: PendingSince = null;

    pendingSince = nextPendingSince(conversationA, pendingSince, 0);
    expect(pollIntervalFor(pendingSince, 0)).toBe(POLL_INTERVAL_MS);

    pendingSince = nextPendingSince(conversationA, pendingSince, MAX_POLL_WAIT_MS - 1_000);
    expect(pollIntervalFor(pendingSince, MAX_POLL_WAIT_MS - 1_000)).toBe(POLL_INTERVAL_MS);

    pendingSince = nextPendingSince(conversationA, pendingSince, MAX_POLL_WAIT_MS + 1_000);
    expect(pollIntervalFor(pendingSince, MAX_POLL_WAIT_MS + 1_000)).toBe(false);
  });

  it(
    'reproduz o bug do Sherlock: mensagem nova depois de uma encalhada volta a pollar — ' +
      'o teto reseta por identidade da mensagem, não por um timestamp global',
    () => {
      const conversationA = conversationWithLastMessage(message({ id: 'assistant-A', role: 'assistant', status: 'processing' }));
      let pendingSince: PendingSince = null;

      pendingSince = nextPendingSince(conversationA, pendingSince, 0);
      expect(pollIntervalFor(pendingSince, 0)).toBe(POLL_INTERVAL_MS);
      pendingSince = nextPendingSince(conversationA, pendingSince, 44_000);
      expect(pollIntervalFor(pendingSince, 44_000)).toBe(POLL_INTERVAL_MS);
      pendingSince = nextPendingSince(conversationA, pendingSince, 46_000);
      expect(pollIntervalFor(pendingSince, 46_000)).toBe(false);

      const conversationB = conversationWithLastMessage(message({ id: 'assistant-B', role: 'assistant', status: 'queued' }));

      pendingSince = nextPendingSince(conversationB, pendingSince, 46_000);
      expect(pendingSince).toEqual({ messageId: 'assistant-B', since: 46_000 });
      expect(pollIntervalFor(pendingSince, 46_000)).toBe(POLL_INTERVAL_MS);

      pendingSince = nextPendingSince(conversationB, pendingSince, 48_000);
      expect(pollIntervalFor(pendingSince, 48_000)).toBe(POLL_INTERVAL_MS);
      pendingSince = nextPendingSince(conversationB, pendingSince, 58_000);
      expect(pollIntervalFor(pendingSince, 58_000)).toBe(POLL_INTERVAL_MS);

      pendingSince = nextPendingSince(conversationB, pendingSince, 46_000 + MAX_POLL_WAIT_MS + 1_000);
      expect(pollIntervalFor(pendingSince, 46_000 + MAX_POLL_WAIT_MS + 1_000)).toBe(false);
    },
  );

  it('mensagem pendente resolve (completed/failed): reseta o teto e para de pollar', () => {
    const pendingConversation = conversationWithLastMessage(message({ id: 'assistant-1', role: 'assistant', status: 'queued' }));
    const resolvedConversation = conversationWithLastMessage(
      message({ id: 'assistant-1', role: 'assistant', status: 'completed', content: 'Pronto' }),
    );

    let pendingSince = nextPendingSince(pendingConversation, null, 0);
    expect(pollIntervalFor(pendingSince, 0)).toBe(POLL_INTERVAL_MS);

    pendingSince = nextPendingSince(resolvedConversation, pendingSince, 2_000);
    expect(pendingSince).toBeNull();
    expect(pollIntervalFor(pendingSince, 2_000)).toBe(false);
  });
});
