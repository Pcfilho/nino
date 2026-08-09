import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { genId } from '@nino/shared';

import { useBilling } from '@/billing/BillingProvider';
import { Banner, Card, Screen, Text } from '@/components/ui';
import {
  MAX_POLL_WAIT_MS,
  useDrPetConversation,
  useSendDrPetMessage,
} from '@/hooks/queries/useDrPetChat';
import { usePetProfile, usePetProfileById } from '@/hooks/queries/usePetProfile';
import { trackWithSession } from '@/lib/analytics';
import { parseDrPetError } from '@/lib/drPetErrors';

import {
  ChatBubble,
  DrPetComposer,
  DrPetDisclaimer,
  DrPetErrorBanner,
  DrPetHeader,
  DrPetQuickQuestions,
  DrPetQuotaCard,
  TypingShimmer,
  type DrPetSendError,
} from './components';
import { isNetworkFailure } from './connectivity';
import { resolveDrPetQuota } from './quota';

const STICKY_DISCLAIMER = [0];

const PENDING_STATUSES = new Set(['queued', 'processing']);

export function DrPetChatScreen() {
  const { t } = useTranslation();
  const { petId: paramPetId } = useLocalSearchParams<{ petId?: string }>();
  const currentProfile = usePetProfile();
  const petId = paramPetId ?? currentProfile.data?.id ?? '';
  const pet = usePetProfileById(petId);
  const conversation = useDrPetConversation(petId);
  const send = useSendDrPetMessage(petId);
  const { isPro } = useBilling();
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<DrPetSendError | null>(null);
  const [quotaClosedByServer, setQuotaClosedByServer] = useState(false);
  const [sendFailedOffline, setSendFailedOffline] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current || !petId) return;
    trackedRef.current = true;
    trackWithSession('dr_pet_chat_viewed', { pet_id: petId });
  }, [petId]);

  const personaName = conversation.data?.personaName ?? t('drPet.fallbackTitle');
  const messages = conversation.data?.messages ?? [];
  const lastMessage = messages.at(-1);
  const pendingReply = lastMessage?.role === 'assistant' && PENDING_STATUSES.has(lastMessage.status);


  const [replyStuck, setReplyStuck] = useState(false);
  const [trackedMessageId, setTrackedMessageId] = useState(lastMessage?.id);
  if (lastMessage?.id !== trackedMessageId) {
    setTrackedMessageId(lastMessage?.id);
    setReplyStuck(false);
  }
  useEffect(() => {
    if (!pendingReply) return;
    const timeout = setTimeout(() => setReplyStuck(true), MAX_POLL_WAIT_MS);
    return () => clearTimeout(timeout);
  }, [pendingReply, lastMessage?.id]);

  const quota = resolveDrPetQuota({
    messages,
    isPro,
    now: new Date(),
    exhaustedByServer: quotaClosedByServer,
  });
  const offline = sendFailedOffline || isNetworkFailure(conversation.error);

  const proCapTrackedRef = useRef(false);
  useEffect(() => {
    if (quota.state !== 'exhausted') {
      proCapTrackedRef.current = false;
      return;
    }
    if (!isPro || proCapTrackedRef.current) return;
    proCapTrackedRef.current = true;
    trackWithSession('dr_pet_pro_cap_hit', { pet_id: petId });
  }, [isPro, quota.state, petId]);

  const sendMessage = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      if (!trimmed || !conversation.data) return;
      setSendError(null);
      setDraft('');
      trackWithSession('dr_pet_message_sent', { pet_id: petId });
      try {
        await send.mutateAsync({
          conversationId: conversation.data.id,
          clientMessageId: genId(),
          content: trimmed,
        });
        setSendFailedOffline(false);
      } catch (error) {
        const detail = parseDrPetError(error);
        const offlineNow = isNetworkFailure(error);
        setSendFailedOffline(offlineNow);
        if (offlineNow) setSendError(null);
        else if (detail?.code === 'drpet_daily_message_quota_exhausted') setQuotaClosedByServer(true);
        else setSendError(detail ?? { code: 'generic' });
        setDraft(trimmed);
      }
    },
    [conversation.data, petId, send],
  );

  const handleQuickQuestion = useCallback(
    (question: string, id: string) => {
      trackWithSession('dr_pet_chip_tapped', { pet_id: petId, chip: id });
      void sendMessage(question);
    },
    [petId, sendMessage],
  );

  const quickQuestionsVisible = !pendingReply && draft.trim().length === 0;
  const quickQuestions = quickQuestionsVisible ? (
    <DrPetQuickQuestions species={pet.data?.species ?? 'dog'} onSelect={handleQuickQuestion} />
  ) : null;

  const loading = conversation.isLoading;
  const loadFailed = Boolean(conversation.error) && !conversation.data;

  return (
    <Screen variant="plain" testID="dr-pet-chat-screen">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          stickyHeaderIndices={STICKY_DISCLAIMER}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          <DrPetDisclaimer />

          {loading ? (
            <View className="flex-1 items-center justify-center px-6 py-4" testID="dr-pet-loading">
              <TypingShimmer />
            </View>
          ) : loadFailed ? (
            <View className="flex-1 justify-center px-6 py-4">
              <Banner tone="info" testID="dr-pet-load-error" message={t('drPet.loadError')} />
            </View>
          ) : (
            <View className="gap-3 px-6 py-4">
              <DrPetHeader
                personaName={personaName}
                subtitle={t('drPet.subtitle', { name: pet.data?.name ?? '' })}
                portraitUri={pet.data?.avatarUri ?? pet.data?.photoUri}
                online={!offline}
                statusLabel={offline ? t('drPet.status.offline') : t('drPet.status.online')}
              />

              {messages.length === 0 ? (
                <>
                  <Card testID="dr-pet-empty" className="max-w-[85%] self-start border-sage/40">
                    <Text>
                      {t('drPet.empty', { persona: personaName, name: pet.data?.name ?? '' })}
                    </Text>
                  </Card>
                  {quickQuestions}
                </>
              ) : (
                messages.map((message) =>
                  PENDING_STATUSES.has(message.status) ? null : (
                    <ChatBubble key={message.id} message={message} />
                  ),
                )
              )}
              {pendingReply && !replyStuck ? <TypingShimmer /> : null}
              {pendingReply && replyStuck ? (
                <Card className="max-w-[80%] self-start" testID="dr-pet-reply-stuck">
                  <Text className="text-sm text-muted-foreground">{t('drPet.stuck')}</Text>
                </Card>
              ) : null}
            </View>
          )}
        </ScrollView>

        {sendError ? <DrPetErrorBanner error={sendError} /> : null}

        {loading || loadFailed ? null : quota.state === 'exhausted' ? (
          <DrPetQuotaCard isPro={isPro} personaName={personaName} />
        ) : (
          <DrPetComposer
            draft={draft}
            onChangeDraft={setDraft}
            onSend={() => void sendMessage(draft)}
            sending={send.isPending}
            offline={offline}
            placeholder={
              offline
                ? t('drPet.offlinePlaceholder')
                : t('drPet.inputPlaceholder', { persona: personaName })
            }
            quotaHint={
              quota.state === 'warning'
                ? isPro
                  ? t('drPet.quota.warningPro', { persona: personaName })
                  : t('drPet.quota.warningFree')
                : null
            }
            quickQuestions={messages.length === 0 ? null : quickQuestions}
          />
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}
