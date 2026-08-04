import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ChatConversation, ChatConversationDetail, ChatMessage } from '@nino/shared';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';

export const drPetKeys = {
  all: () => [...queryKeys.all, 'dr-pet'] as const,
  detail: (userId: string, conversationId: string) => [...drPetKeys.all(), userId, conversationId] as const,
};

export const POLL_INTERVAL_MS = 2000;
// Teto do poll (Sherlock, review #208): o backend processa a resposta numa fila in-process sem
// reaper — se a instância reciclar no meio do voo (deploy, scale-to-zero do Cloud Run), a
// mensagem fica presa em queued/processing pra sempre e o poll nunca para sozinho. Client-side
// não resolve a causa raiz (isso é backend, follow-up próprio), mas evita poll infinito e
// devolve o tutor pra um estado recuperável em vez de um shimmer eterno.
export const MAX_POLL_WAIT_MS = 45_000;

function hasPendingReply(conversation: ChatConversationDetail | undefined): boolean {
  const last = conversation?.messages.at(-1);
  return last?.role === 'assistant' && (last.status === 'queued' || last.status === 'processing');
}

export type PendingSince = { messageId: string | undefined; since: number } | null;

// Sherlock, review #208 (round 2): o teto de espera precisa resetar por IDENTIDADE da mensagem
// pendente, não por um timestamp global. Antes, `pendingSinceRef` só zerava quando
// `hasPendingReply` virava false — condição que nunca ocorre entre uma mensagem encalhada e a
// próxima, porque o backend insere user+assistant na mesma transação (a próxima mensagem também
// nasce queued). Resultado: depois que a PRIMEIRA mensagem estourava o teto, toda mensagem nova
// nascia sem poll nenhum. Alinhado ao que a tela já faz com `trackedMessageId`.
export function nextPendingSince(
  conversation: ChatConversationDetail | undefined,
  current: PendingSince,
  now: number,
): PendingSince {
  if (!hasPendingReply(conversation)) return null;
  const pendingMessageId = conversation?.messages.at(-1)?.id;
  if (current?.messageId === pendingMessageId) return current;
  return { messageId: pendingMessageId, since: now };
}

export function pollIntervalFor(pendingSince: PendingSince, now: number): number | false {
  if (!pendingSince) return false;
  return now - pendingSince.since > MAX_POLL_WAIT_MS ? false : POLL_INTERVAL_MS;
}

// Backend (#11/#169) não tem endpoint de "pegar/criar a conversa ativa". Criar a conversa é uma
// mutation explícita (não mais dentro do queryFn de leitura, Sherlock #208: side-effect de
// escrita dentro de uma query concorrente podia criar 2 conversas em montagens simultâneas) —
// `startedRef` evita disparar duas vezes na mesma instância do hook.
export function useDrPetConversation(petId: string) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  const [conversationId, setConversationId] = useState<string | null>(null);
  const startedRef = useRef(false);

  const ensureConversation = useMutation({
    mutationFn: async (): Promise<ChatConversation> => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      const conversations = await apiRequest<ChatConversation[]>(
        `/pets/${petId}/chat/conversations`,
        token,
      );
      if (conversations[0]) return conversations[0];
      return apiRequest<ChatConversation>(`/pets/${petId}/chat/conversations`, token, {
        method: 'POST',
      });
    },
    onSuccess: (created) => setConversationId(created.id),
  });
  // `mutate` é estável entre renders (React Query v5) — sem precisar de um ref pra "última
  // versão", só listar na dependência.
  const { mutate: ensureMutate } = ensureConversation;

  useEffect(() => {
    if (startedRef.current || !userId || !petId) return;
    startedRef.current = true;
    ensureMutate();
  }, [userId, petId, ensureMutate]);

  const pendingSinceRef = useRef<PendingSince>(null);
  const detail = useQuery({
    queryKey: drPetKeys.detail(userId ?? 'anonymous', conversationId ?? ''),
    enabled: Boolean(userId && conversationId),
    queryFn: async (): Promise<ChatConversationDetail> => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<ChatConversationDetail>(
        `/pets/${petId}/chat/conversations/${conversationId}`,
        token,
      );
    },
    // Poll (mesmo padrão de useGeneration.ts) enquanto a última mensagem estiver
    // queued/processing — sem SSE por decisão do escopo negativo da #203. Para sozinho após
    // MAX_POLL_WAIT_MS de espera pela MESMA mensagem pra não gastar requisições indefinidamente
    // numa conversa envenenada (ver `nextPendingSince` acima).
    refetchInterval: (query) => {
      const now = Date.now();
      pendingSinceRef.current = nextPendingSince(query.state.data, pendingSinceRef.current, now);
      return pollIntervalFor(pendingSinceRef.current, now);
    },
  });

  return {
    data: detail.data,
    isLoading: ensureConversation.isPending || detail.isLoading,
    error: ensureConversation.error ?? detail.error,
  };
}

export function useSendDrPetMessage(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      conversationId,
      clientMessageId,
      content,
    }: {
      conversationId: string;
      clientMessageId: string;
      content: string;
    }) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<ChatMessage>(
        `/pets/${petId}/chat/conversations/${conversationId}/messages`,
        token,
        { method: 'POST', body: JSON.stringify({ clientMessageId, content }) },
      );
    },
    onSuccess: (_message, variables) => {
      void client.invalidateQueries({ queryKey: drPetKeys.detail(user!.id, variables.conversationId) });
    },
  });
}
