import type { DailyDigestItem } from '@nino/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Banner, Button, EmptyState, Loading, Screen } from '@/components/ui';
import { useDailyDigest } from '@/hooks/queries/useDailyDigest';
import { useConfirmDose, useMedicationAgenda } from '@/hooks/queries/useMedications';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { track } from '@/lib/analytics';
import { petVoiceKey } from '@/lib/petVoice';
import { NinoBondCard } from '@/screens/NinoEvolution/components';
import { isNightWindow } from '@/screens/NinoEvolution/hooks';
import { useSettingsStore } from '@/stores/useSettingsStore';

import {
  AllDoneSeal,
  DigestGreeting,
  DigestMedicationCard,
  DigestRecordRow,
  DigestReminderCard,
  DiscoveryCard,
  NextCareCard,
  StageEntrance,
  dayPeriodFor,
  type MedicationDigestItem,
} from './components';
import {
  localDate,
  useDailyDigestReminder,
  useDiscoveryOfTheDay,
  useNextCare,
} from './hooks';

export function DailyDigestScreen() {
  const { t } = useTranslation();
  const petVoiceEnabled = useSettingsStore((state) => state.petVoiceEnabled);
  // #227: petId chega via param (aberto como modal, ex. notificação) OU cai pro pet corrente
  // (aberto como raiz da tab "Hoje" — sem history/params pra herdar).
  const { petId: paramPetId } = useLocalSearchParams<{ petId?: string }>();
  const currentProfile = usePetProfile();
  const petId = paramPetId ?? currentProfile.data?.id ?? '';
  const date = localDate();
  const digest = useDailyDigest(petId, date);
  const confirmDose = useConfirmDose(petId, date);
  const reminder = useDailyDigestReminder(petId);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const state = digest.data?.state;
  const allDone = state === 'complete';
  // As três queries do palco só existem no estado-prêmio, e é o `petId` vazio que as desliga
  // (todas são `enabled: Boolean(userId && petId)`): quem abre a Hoje com pendências não paga
  // requisição por um card que não vai renderizar.
  const agenda = useMedicationAgenda(allDone ? petId : '', date);
  const nextCare = useNextCare(allDone ? petId : '');
  const discovery = useDiscoveryOfTheDay(currentProfile.data?.species, currentProfile.data?.name);

  useEffect(() => {
    if (digest.data)
      track('digest_viewed', { state: digest.data.state, count: digest.data.items.length });
  }, [digest.data]);

  const now = new Date();
  const petName = currentProfile.data?.name ?? '';
  // O que a spec-11 §4 chama de "contagem do dia". Hoje só a dose tem confirmação POR DIA (peso
  // e vacina são registros datados, feitos na superfície deles), então a agenda de medicação é a
  // fonte inteira do número — não uma amostra dele.
  const confirmedToday = (agenda.data ?? []).filter((dose) => dose.status === 'given').length;
  const sealVariant = isNightWindow(now) ? 'night' : confirmedToday > 0 ? 'day' : 'freeDay';

  const greetingFact = !digest.data
    ? t('dailyDigest.greeting.factLoading')
    : digest.data.state === 'empty'
      ? t('dailyDigest.greeting.factEmpty')
      : digest.data.state === 'pending'
        ? t('dailyDigest.greeting.factPending', { count: digest.data.items.length })
        : petName
          ? t(petVoiceKey('dailyDigest.greeting.factComplete', petVoiceEnabled), { name: petName })
          : t('dailyDigest.greeting.factCompleteAnon');

  const completeDose = async (item: MedicationDigestItem) => {
    setConfirmingId(item.id);
    try {
      await confirmDose.mutateAsync({
        medicationId: item.medicationId,
        input: {
          scheduledAt: item.scheduledAt,
          status: 'given',
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        },
      });
      track('digest_item_completed', { kind: item.kind });
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } finally {
      setConfirmingId(null);
    }
    // Digest e evolução do Nino são invalidados no `onSettled` de `useConfirmDose` — mecanismo
    // único, compartilhado com o sheet da notificação (#376). Refetch manual aqui só duplicaria
    // o GET do digest a cada confirmação.
  };

  const openSource = (item: DailyDigestItem) => {
    if (item.kind === 'immunization') {
      router.push({ pathname: '/vaccinations', params: { petId } });
    } else if (item.kind === 'weight') {
      router.push({ pathname: '/weights', params: { petId } });
    }
  };

  return (
    // `stage` em TODOS os ramos, não só no all-done: a Hoje é um palco emocional pela §3.1 da
    // direção, e trocar de shell quando o dado chega é exatamente o pulo de tela que a regra 2 do
    // `padroes-de-tela.md` §8 proíbe.
    //
    // O `ScrollView` é meu, e o padding do shell sai (`p-0`) para ele: `stage` não rola por ter
    // nascido para o funil, onde a tela cabe inteira; a Hoje com pendências não cabe. Com o
    // padding no shell, o conteúdo seria cortado 24pt abaixo da borda em vez de na borda.
    <Screen variant="stage" testID="daily-digest-screen" className="gap-0 p-0">
      <ScrollView contentContainerClassName="gap-5 px-6 py-6">
        {/* #227: sem histórico pra voltar quando aberta como raiz da tab "Hoje" — só a versão
            modal (notificação/push com petId) precisa do botão. */}
        {router.canGoBack() ? (
          <Button
            testID="daily-digest-back"
            variant="ghost"
            title={t('common.back')}
            onPress={() => router.back()}
          />
        ) : null}

        <DigestGreeting period={dayPeriodFor(now)} fact={greetingFact} />

        {digest.isLoading ? <Loading testID="daily-digest-loading" /> : null}
        {digest.error ? (
          <Banner tone="error" testID="daily-digest-error" message={t('dailyDigest.error')} />
        ) : null}

        {state === 'empty' ? (
          // #501: o CTA é incondicional e vai pro perfil. Ele já dependeu de `router.canGoBack()`
          // e chamava `router.back()` — herança de quando o fecho do funil era `push`. Desde a
          // #375 a aterrissagem pós-funil é `replace` (sem pilha), então na primeira sessão — o
          // pior dia para sumir — o botão não renderizava nada; e quando havia pilha, `back()`
          // devolvia para a captura, contradizendo o próprio rótulo ("Voltar ao perfil").
          <EmptyState
            testID="daily-digest-empty"
            title={t(petVoiceKey('dailyDigest.emptyTitle', petVoiceEnabled))}
            body={t(petVoiceKey('dailyDigest.emptyBody', petVoiceEnabled))}
            ctaLabel={t('dailyDigest.emptyCta')}
            onPressCta={() => router.push('/pet-profile')}
          />
        ) : null}

        {state === 'pending' ? (
          <>
            <NinoBondCard petId={petId} />
            {digest.data?.items.map((item) =>
              item.kind === 'medication' ? (
                <DigestMedicationCard
                  key={item.id}
                  item={item}
                  now={now}
                  petVoiceEnabled={petVoiceEnabled}
                  confirming={confirmingId === item.id}
                  onConfirm={() => void completeDose(item)}
                />
              ) : (
                <DigestRecordRow
                  key={item.id}
                  item={item}
                  petVoiceEnabled={petVoiceEnabled}
                  onPress={() => openSource(item)}
                />
              )
            )}
          </>
        ) : null}

        {allDone ? (
          // O palco da spec-11 §2, na ordem dela: herói (mascote 160pt + vínculo), selo,
          // próximo cuidado, descoberta. O rodapé "esqueceu algo ontem?" pertence ao estado com
          // pendências e está ausente aqui de propósito — no all-done não há o que esquecer.
          <>
            <StageEntrance index={0}>
              <NinoBondCard petId={petId} variant="stage" />
            </StageEntrance>
            <StageEntrance index={1}>
              <AllDoneSeal variant={sealVariant} confirmedToday={confirmedToday} />
            </StageEntrance>
            {nextCare ? (
              <StageEntrance index={2}>
                <NextCareCard
                  care={nextCare}
                  now={now}
                  onPress={() =>
                    router.push({
                      pathname: nextCare.kind === 'medication' ? '/medications' : '/vaccinations',
                      params: { petId },
                    })
                  }
                />
              </StageEntrance>
            ) : null}
            {discovery ? (
              <StageEntrance index={3}>
                <DiscoveryCard discovery={discovery} />
              </StageEntrance>
            ) : null}
          </>
        ) : null}

        <DigestReminderCard reminder={reminder} petVoiceEnabled={petVoiceEnabled} />
      </ScrollView>
    </Screen>
  );
}
