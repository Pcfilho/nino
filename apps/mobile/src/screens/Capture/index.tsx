import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Banner, Button, Confetti, Screen, Sparkles } from '@/components/ui';
import { resolveAnonReturnDestination, useAnonReturn } from '@/hooks/useAnonReturn';
import { useGeneration } from '@/hooks/useGeneration';
import { useGenerationContinuity } from '@/hooks/useGenerationContinuity';
import { useSetRating } from '@/hooks/useSetRating';
import { copyText } from '@/lib/clipboard';
import { DEV_PET_DATA_URL } from '@/lib/dev/test-pet';
import { track, trackWithSession } from '@/lib/analytics';
import { classifyGenerationDegradedState } from '@/lib/generationErrors';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { CaptureHeader } from './components/CaptureHeader';
import { CaptureStart } from './components/CaptureStart';
import { GenerationErrorScreen } from './components/GenerationErrorScreen';
import { GenerationSkeleton } from './components/GenerationSkeleton';
import { GuidedCapture } from './components/GuidedCapture';
import { PetNamePrompt } from './components/PetNamePrompt';
import { PhotoConfirm } from './components/PhotoConfirm';
import { RevealScrollArea } from './components/RevealScrollArea';
import { SetReveal } from './components/SetReveal';
import { SignUpInvite } from './components/SignUpInvite';
import { SingleReveal } from './components/SingleReveal';
import { useCapturePhotoSource } from './hooks/useCapturePhotoSource';
import { useGenerationFailureReport } from './hooks/useGenerationFailureReport';
import { usePostSignupSeed } from './hooks/usePostSignupSeed';
import { useVisionIdentitySync } from './hooks/useVisionIdentitySync';

const CLERK_CONFIGURED = !!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

export function CaptureScreen() {
  const { t } = useTranslation();
  const {
    status,
    portraitUrl: polledPortraitUrl,
    portraits,
    photo: generatingPhoto,
    identity,
    error,
    generate,
    jobId: polledJobId,
    reset: resetGeneration,
    retry,
    resume,
  } = useGeneration();
  const { portraitUrl, jobId, restoring, reset } = useGenerationContinuity({
    status,
    jobId: polledJobId,
    portraitUrl: polledPortraitUrl,
    error,
    resume,
    reset: resetGeneration,
  });
  const {
    submit: submitSetRating,
    submitted: setRatingSubmitted,
    errorKey: setRatingErrorKey,
  } = useSetRating();
  const { petId: petIdParam } = useLocalSearchParams<{ petId?: string | string[] }>();
  const petId = typeof petIdParam === 'string' && petIdParam.length > 0 ? petIdParam : null;
  const photoSource = useCapturePhotoSource({ petId, generate });

  const [signedUp, setSignedUp] = useState(false);
  const [singleRevealReady, setSingleRevealReady] = useState(false);
  const [copiedRequestId, setCopiedRequestId] = useState<string | null>(null);
  const [petNameStepDone, setPetNameStepDone] = useState(false);
  const [signUpDeclined, setSignUpDeclined] = useState(false);
  const signUpCompleted = useSheetReturnStore((state) => state.signUpCompleted);
  const consumeSignUpCompletion = useSheetReturnStore((state) => state.consumeSignUpCompletion);
  const shareChoice = useSheetReturnStore((state) => state.shareChoice);
  const consumeShareChoice = useSheetReturnStore((state) => state.consumeShareChoiceAction);
  const [pendingShareChoice, setPendingShareChoice] = useState<ShareChoice | null>(null);
  const handleShareChoiceHandled = useCallback(() => setPendingShareChoice(null), []);
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      setPendingShareChoice(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );
  const { user: authUser } = useAuth();
  const { petSeedFailed } = usePostSignupSeed(signedUp);
  const anonSeedRecoveryReturn = useAnonReturn(petSeedFailed && !authUser);
  const petName = useOnboardingStore((state) => state.petName);
  const setPetName = useOnboardingStore((state) => state.setPetName);
  const busy = status === 'queued' || status === 'processing';
  const isSet = !!portraits && portraits.length > 0;
  const revealReady = isSet || (!!portraitUrl && singleRevealReady);
  const showPetNamePrompt = revealReady && !authUser && !petNameStepDone;
  const showSignUpCta =
    CLERK_CONFIGURED && !authUser && revealReady && petNameStepDone && !signUpDeclined;
  const petDisplayName = petName.trim() || t('common.petFallbackName');
  const retryingRef = useRef(false);

  const handleRetry = useCallback(() => {
    if (retryingRef.current) return;
    retryingRef.current = true;
    try {
      void Promise.resolve(retry()).finally(() => {
        retryingRef.current = false;
      });
    } catch {
      retryingRef.current = false;
    }
  }, [retry]);

  useVisionIdentitySync(polledJobId, identity);

  useEffect(() => {
    if (!signUpCompleted) return;
    consumeSignUpCompletion();
    queueMicrotask(() => setSignedUp(true));
  }, [consumeSignUpCompletion, signUpCompleted]);

  const handlePetNameSubmit = useCallback(
    (name: string) => {
      setPetName(name);
      setPetNameStepDone(true);
      trackWithSession('pet_name_captured');
    },
    [setPetName],
  );

  const handlePetNameSkip = useCallback(() => {
    setPetNameStepDone(true);
    trackWithSession('pet_name_skipped');
  }, []);

  const leaveCapture = useCallback(() => {
    const hasStack = router.canGoBack();
    trackWithSession('capture_abandoned', { had_stack: hasStack });
    if (hasStack) {
      router.back();
      return;
    }
    if (authUser) {
      router.replace('/');
      return;
    }
    void (async () => {
      const destination = await resolveAnonReturnDestination();
      if (destination === '/anon-home') {
        router.replace({ pathname: '/anon-home', params: { skipResume: '1' } });
        return;
      }
      router.replace(destination === '/capture' ? '/onboarding' : destination);
    })();
  }, [authUser]);

  const trackedSetViewedRef = useRef(false);
  useEffect(() => {
    if (isSet && !trackedSetViewedRef.current) {
      trackedSetViewedRef.current = true;
      trackWithSession('set_viewed', { count: portraits?.length ?? 0 });
    }
  }, [isSet, portraits]);

  useGenerationFailureReport(error);

  const submitSamePet = useCallback(
    (samePet: boolean) => {
      if (!jobId) return;
      void submitSetRating(jobId, samePet);
    },
    [jobId, submitSetRating],
  );

  const copyRequestId = useCallback((requestId: string) => {
    void copyText(requestId)
      .then(() => setCopiedRequestId(requestId))
      .catch(() => undefined);
  }, []);

  const degraded = error ? classifyGenerationDegradedState(error) : null;
  const errorPresentation = degraded?.presentation ?? null;

  const captureExitLabel = t('capture.exit');
  const captureTitle = t('capture.title');

  if (error && degraded && errorPresentation !== 'banner') {
    return (
      <GenerationErrorScreen
        error={error}
        degraded={degraded}
        copiedRequestId={copiedRequestId}
        onCopyRequestId={copyRequestId}
        onRetry={handleRetry}
        onReset={(guidedRetryReason) => {
          if (guidedRetryReason !== undefined) photoSource.setGuidedHint(guidedRetryReason);
          reset();
        }}
        onExit={leaveCapture}
        exitLabel={captureExitLabel}
        title={captureTitle}
      />
    );
  }

  const showSingleReveal = !!portraitUrl && !isSet;

  return (
    <Screen variant="stage" testID="capture-screen">
      <CaptureHeader
        showExit={!portraitUrl}
        showTitle={!showSingleReveal}
        onExit={leaveCapture}
        exitLabel={captureExitLabel}
        title={captureTitle}
      />

      <RevealScrollArea scroll={!!portraitUrl}>
        {isSet ? (
          <SetReveal
            jobId={jobId}
            portraits={portraits ?? []}
            submitted={setRatingSubmitted}
            errorKey={setRatingErrorKey}
            onSubmitSamePet={submitSamePet}
          />
        ) : null}

        {showSingleReveal ? (
          <SingleReveal
            jobId={jobId}
            portraitUrl={portraitUrl}
            onRetake={(reason) => {
              photoSource.setGuidedHint(reason ?? null);
              reset();
            }}
            onReadyChange={setSingleRevealReady}
            pendingShareChoice={pendingShareChoice}
            onShareChoiceHandled={handleShareChoiceHandled}
          />
        ) : null}

        {showPetNamePrompt ? (
          <PetNamePrompt
            initialName={petName}
            onSubmit={handlePetNameSubmit}
            onSkip={handlePetNameSkip}
          />
        ) : null}

        {showSignUpCta ? (
          <SignUpInvite
            name={petDisplayName}
            onSignUp={() => {
              trackWithSession('signup_prompted', { has_pet_name: petName.trim().length > 0 });
              router.push('/sign-up');
            }}
            onDecline={() => {
              trackWithSession('signup_declined');
              setSignUpDeclined(true);
            }}
          />
        ) : null}

        {petSeedFailed ? (
          <View className="mt-5 w-full gap-3" testID="pet-seed-error-block">
            <Banner testID="pet-seed-error" tone="error" message={t('capture.petSeedError')} />
            <Button
              testID="pet-seed-create-profile"
              variant="secondary"
              title={t('capture.petSeedCreateProfile')}
              onPress={() => {
                trackWithSession('pet_seed_recovery_selected');
                router.replace(authUser ? '/pet-profile' : anonSeedRecoveryReturn.destination);
              }}
            />
          </View>
        ) : null}
      </RevealScrollArea>

      {!portraitUrl && photoSource.guidedCameraOpen ? (
        <GuidedCapture
          onCaptured={photoSource.handleGuidedCaptured}
          onCancel={photoSource.cancelGuidedCapture}
          onPermissionDenied={photoSource.denyCameraPermission}
        />
      ) : null}

      {!portraitUrl && !photoSource.guidedCameraOpen && !restoring ? (
        photoSource.pendingPhoto ? (
          <PhotoConfirm
            dataUrl={photoSource.pendingPhoto.dataUrl}
            source={photoSource.pendingPhoto.source}
            onConfirm={photoSource.confirmPhoto}
            onRetake={photoSource.retakePhoto}
          />
        ) : busy ? (
          <GenerationSkeleton petName={petName} photoDataUrl={generatingPhoto} />
        ) : (
          <CaptureStart
            guidedHint={photoSource.guidedHint}
            permissionDenied={photoSource.permissionDenied}
            bannerError={errorPresentation === 'banner' ? error : null}
            onRetryGeneration={handleRetry}
            onTakePhoto={() =>
              photoSource.runWithConsent(() => void photoSource.handleTakePhotoPress())
            }
            onPickPhoto={() =>
              photoSource.runWithConsent(() => void photoSource.handlePickPhotoPress())
            }
            onDevGenerate={(mode) =>
              photoSource.runWithConsent((granted) => {
                if (mode === 'set') {
                  track('dev_generate_set_pressed');
                  trackWithSession('photo_uploaded', { mode: 'set', source: 'dev' });
                } else {
                  track('dev_generate_pressed');
                  trackWithSession('photo_uploaded', { source: 'dev' });
                }
                void generate(DEV_PET_DATA_URL, 'pixar', mode, granted);
              })
            }
          />
        )
      ) : null}

      {showSingleReveal ? (
        <View pointerEvents="none" className="absolute inset-0" testID="reveal-ambient">
          <Sparkles testID="reveal-sparkles" active={singleRevealReady} />
          <Confetti testID="reveal-confetti" active={singleRevealReady} />
        </View>
      ) : null}
    </Screen>
  );
}
