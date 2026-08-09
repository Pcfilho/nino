import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Button, EmptyState, Loading, NinoGuide, Screen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { getLatestCartoon, type LocalCartoon } from '@/lib/localCartoon';
import { getPendingGeneration } from '@/lib/pendingGeneration';
import { dismissSignupInvite, isSignupInviteDismissed } from '@/lib/signupInvite';
import { useShareCorridorExecutor } from '@/screens/Capture/components/useShareCorridorExecutor';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { CartoonShowcase } from './components/CartoonShowcase';
import { SignupInviteCard } from './components/SignupInviteCard';

export interface AnonHomeScreenProps {
  showSignupInvite?: boolean;
  resumePendingGeneration?: boolean;
  onSignupCompleted?: () => void;
}

export function AnonHomeScreen({
  showSignupInvite = true,
  resumePendingGeneration = true,
  onSignupCompleted,
}: AnonHomeScreenProps = {}) {
  const { t } = useTranslation();
  const [cartoon, setCartoon] = useState<LocalCartoon | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteDismissed, setInviteDismissed] = useState(true);
  const [signedUpHere, setSignedUpHere] = useState(false);
  const viewedRef = useRef(false);
  const resumedRef = useRef(false);
  const signUpCompleted = useSheetReturnStore((state) => state.signUpCompleted);
  const consumeSignUpCompletion = useSheetReturnStore((state) => state.consumeSignUpCompletion);
  const anotherCartoonAction = useSheetReturnStore((state) => state.anotherCartoonAction);
  const consumeAnotherCartoonAction = useSheetReturnStore((state) => state.consumeAnotherCartoonAction);
  const shareChoice = useSheetReturnStore((state) => state.shareChoice);
  const consumeShareChoice = useSheetReturnStore((state) => state.consumeShareChoiceAction);
  const shareStoriesRef = useRef<View>(null);
  const shareFeedRef = useRef<View>(null);
  const shareExecutor = useShareCorridorExecutor({ stories: shareStoriesRef, feed: shareFeedRef });


  useFocusEffect(
    useCallback(() => {
      if (!signUpCompleted) return;
      consumeSignUpCompletion();
      setSignedUpHere(true);
      trackWithSession('anon_home_signup_completed');
      onSignupCompleted?.();
    }, [consumeSignUpCompletion, onSignupCompleted, signUpCompleted]),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const [latest, dismissed] = await Promise.all([
          getLatestCartoon(),
          isSignupInviteDismissed(),
        ]);
        if (cancelled) return;
        setCartoon(latest);
        setInviteDismissed(dismissed);
        setLoading(false);
        if (!viewedRef.current) {
          viewedRef.current = true;
          trackWithSession('anon_home_viewed', { has_cartoon: latest !== null });
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (!anotherCartoonAction) return;
      consumeAnotherCartoonAction();
      router.push('/capture');
    }, [anotherCartoonAction, consumeAnotherCartoonAction]),
  );

  const executeShareChoice = useCallback(
    (choice: ShareChoice) => {
      void shareExecutor.runFormat(choice.format, choice.intent, cartoon?.jobId ?? null);
    },
    [shareExecutor, cartoon],
  );
  const executeShareChoiceRef = useRef(executeShareChoice);
  useEffect(() => {
    executeShareChoiceRef.current = executeShareChoice;
  });
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      executeShareChoiceRef.current(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );

  useEffect(() => {
    if (resumedRef.current) return;
    resumedRef.current = true;
    if (!resumePendingGeneration) return;
    void (async () => {
      if (await getPendingGeneration()) router.push('/capture');
    })();
  }, [resumePendingGeneration]);

  const openShareFormat = useCallback(
    (intent: 'share' | 'save') => {
      if (!cartoon) return;
      trackWithSession('anon_home_share_opened', { intent, generation_job_id: cartoon.jobId });
      router.push({
        pathname: '/share-format',
        params: { portraitUrl: cartoon.uri, jobId: cartoon.jobId, intent },
      });
    },
    [cartoon],
  );

  const declineInvite = useCallback(() => {
    trackWithSession('anon_home_signup_declined');
    setInviteDismissed(true);
    void dismissSignupInvite();
  }, []);

  const acceptInvite = useCallback((origin: 'card' | 'link') => {
    trackWithSession('anon_home_signup_opened', { origin });
    router.push('/sign-up');
  }, []);

  if (loading) {
    return (
      <Screen variant="stage" testID="anon-home-loading" className="items-center justify-center">
        <Loading testID="anon-home-loading-indicator" size="large" />
      </Screen>
    );
  }

  return (
    <Screen variant="stage" testID="anon-home-screen" className="gap-0 p-0">
      <ScrollView
        contentContainerClassName="gap-5 px-6 pb-10 pt-2"
        showsVerticalScrollIndicator={false}
      >
        {showSignupInvite && inviteDismissed && !signedUpHere ? (
          <View className="flex-row justify-end">
            <Button
              testID="anon-home-signup-link"
              variant="ghost"
              title={t('anonHome.signup.link')}
              onPress={() => acceptInvite('link')}
            />
          </View>
        ) : null}

        <View className="items-center">
          <NinoGuide
            message={cartoon ? t('anonHome.greeting') : t('anonHome.greetingWithoutCartoon')}
            expression="happy"
            variant="stage"
            testID="anon-home-nino"
          />
        </View>

        {cartoon ? (
          <CartoonShowcase
            cartoon={cartoon}
            executor={shareExecutor}
            storiesRef={shareStoriesRef}
            feedRef={shareFeedRef}
            onOpenShareFormat={openShareFormat}
          />
        ) : (
          <EmptyState
            variant="compact"
            testID="anon-home-no-cartoon"
            title={t('anonHome.emptyTitle')}
            body={t('anonHome.empty')}
          />
        )}

        <Button
          testID="anon-home-another"
          title={t('anonHome.another')}
          onPress={() => router.push('/another-cartoon')}
        />

        {!showSignupInvite || inviteDismissed || signedUpHere ? null : (
          <SignupInviteCard onAccept={() => acceptInvite('card')} onDecline={declineInvite} />
        )}
      </ScrollView>
    </Screen>
  );
}
