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

// Item 0 sticky (disclaimer) do ScrollView desta tela — ver comentário em DrPetDisclaimer.tsx
// sobre por que isso substitui o padding manual de insets.top do #234.
const STICKY_DISCLAIMER = [0];

const PENDING_STATUSES = new Set(['queued', 'processing']);

export function DrPetChatScreen() {
  const { t } = useTranslation();
  // #227: petId chega via param (push a partir do Perfil) OU cai pro pet corrente (aberto direto
  // como raiz da tab "Dr. Pet").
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

  // Sem `setOptions({ title })`: o header nativo desta raiz está DESLIGADO no `_layout`, pela mesma
  // exceção do `/daily-digest` (`navegacao.md` §4.3) — a persona mora no `DrPetHeader`, que carrega
  // avatar, subtítulo e status, e nada disso cabe num título nativo. Mandar título para um header
  // que não existe empilhava dois "Dr. {nome}" e enterrava o disclaimer CFMV atrás da barra.
  // O débito da cerca segue pago: a decisão de header não está aqui, está no `_layout`.

  // Mensagem órfã (Sherlock, review #208): se a resposta nunca resolver (fila in-process do
  // backend sem reaper — causa raiz é backend, follow-up próprio), o poll para sozinho depois
  // de MAX_POLL_WAIT_MS mas a tela não pode ficar com o shimmer girando pra sempre como se
  // ainda estivesse tentando. `replyStuck` troca o shimmer por um estado recuperável.
  //
  // O reset ao trocar de mensagem acontece durante o render (padrão "ajustar estado quando uma
  // prop muda" dos docs do React), não dentro do efeito — o efeito só assina o timer e seta
  // `true` no callback, nunca chama setState síncrono no corpo dele.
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

  // O relógio é lido no render de propósito: a cota reseta à meia-noite LOCAL e não há evento de
  // virada de dia: quem reavalia é o próximo render (envio, poll, volta pra tab).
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
    // Calibra o teto com dado real (spec-07 §6b): se quem paga bate no teto com frequência, o
    // número está baixo — o teto protege custo, não pode virar atrito de assinante.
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
        // Uma falha, um aviso. Cota estourada vira o CARD (que já diz a mesma coisa com mais
        // contexto e com a saída) e falta de rede vira o ESTADO OFFLINE do campo — em nenhum dos
        // dois o banner genérico acrescenta informação, e dois avisos da mesma falha é o drama
        // que a ADR 0007 proíbe. O banner fica com o que só ele sabe explicar.
        if (offlineNow) setSendError(null);
        else if (detail?.code === 'drpet_daily_message_quota_exhausted') setQuotaClosedByServer(true);
        else setSendError(detail ?? { code: 'generic' });
        setDraft(trimmed); // devolve o texto pro tutor não perder o que escreveu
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

  // Os chips somem enquanto a resposta está sendo digitada (spec-07 §4) e enquanto o tutor está
  // digitando a dele: tocar num chip ENVIA, então deixá-los à mão no meio de uma frase meio
  // escrita seria oferecer um atalho que descarta o que o tutor já disse.
  const quickQuestionsVisible = !pendingReply && draft.trim().length === 0;
  const quickQuestions = quickQuestionsVisible ? (
    <DrPetQuickQuestions species={pet.data?.species ?? 'dog'} onSelect={handleQuickQuestion} />
  ) : null;

  const loading = conversation.isLoading;
  const loadFailed = Boolean(conversation.error) && !conversation.data;

  return (
    // `plain` (`padroes-de-tela.md` §3): o chat gerencia a própria rolagem, então o shell entrega
    // só a safe area. Um ScrollView só, em todos os ramos — antes eram três, um por estado, e era
    // por isso que o disclaimer sticky precisava ser remontado (e lembrado) três vezes.
    <Screen variant="plain" testID="dr-pet-chat-screen">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          // #195 (Lupa): disclaimer como item 0 sticky de um ScrollView com
          // contentInsetAdjustmentBehavior="automatic" — o mesmo mecanismo nativo que já posiciona
          // o conteúdo de toda tela com headerLargeTitle corretamente, sem padding manual (padding
          // via insets.top cobria só a status bar, não a altura real do header expandido).
          contentInsetAdjustmentBehavior="automatic"
          stickyHeaderIndices={STICKY_DISCLAIMER}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          <DrPetDisclaimer />

          {loading ? (
            // Shimmer, não spinner (critério de aceite da #203) — cobre tanto o carregamento
            // inicial do histórico quanto a espera de resposta (TypingShimmer abaixo).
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
                // O vazio vira "3 caminhos prontos" (spec-07 §5): a bolha de boas-vindas mais os
                // chips logo abaixo dela, não colados no input.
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
          // Sem `onPressUpgrade`: o convite fica na copy até o paywall ganhar um endereço dentro
          // do shell. Ele é alcançável só de dentro do funil hoje (`navegacao.md` §5.3, lacuna
          // DECLARADA como decisão de produto), e a tripwire de
          // `__tests__/aterrissagem-pos-funil.test.ts` existe justamente pra que a primeira porta
          // seja aberta por quem for revisitar as aterrissagens do Paywall, não de passagem por
          // uma tela de chat.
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
