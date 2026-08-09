import * as Haptics from 'expo-haptics';
import { Image, type ImageLoadEventData, type ImageSource } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { RATING_TAGS } from '@nino/shared';

import { Banner, Button, Chip, NinoGuide, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useRating } from '@/hooks/useRating';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { likenessRetryReason, type GuidedRetryReason } from '@/lib/guidedRetry';
import { requestReviewForGesture } from '@/lib/reviewPromptGesture';
import { GuidedRetry } from '@/screens/Capture/components/GuidedRetry';
import { NinoMascot } from '@/components/ui/NinoMascot';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useReviewPromptGateStore } from '@/stores/useReviewPromptGateStore';
import { type ShareChoice } from '@/stores/useSheetReturnStore';

import { ShareCard } from './ShareCard';
import { useShareCorridorExecutor } from './useShareCorridorExecutor';

interface SingleRevealProps {
  jobId: string | null;
  onRetake: (reason?: GuidedRetryReason) => void;
  portraitUrl: string;
  onReadyChange?: (ready: boolean) => void;
  pendingShareChoice: ShareChoice | null;
  onShareChoiceHandled: () => void;
}

export const REVEAL_SIZE = 240;
const GLOW_SIZE = Math.round(REVEAL_SIZE * 1.4);
const CONTACT_SHADOW_WIDTH = 150;
export const CONTACT_SHADOW_HEIGHT = 26;
const SHIMMER_CYCLE_MS = 900;
const HAPTIC_DELAY_MS = 400;

type ImageState = 'loading' | 'loaded' | 'error';

const RATING_STICKERS = {
  legal: require('../../../../assets/emoji/nino-emoji-coracao.png') as ImageSource,
  ruim: require('../../../../assets/emoji/nino-emoji-pensativo.png') as ImageSource,
};

function RatingSticker({
  verdict,
  label,
  selected,
  dimmed,
}: {
  verdict: 'legal' | 'ruim';
  label: string;
  selected: boolean;
  dimmed: boolean;
}) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = selected
      ? withSequence(
          withSpring(1.12, { damping: 9, stiffness: 220 }),
          withSpring(1.06, { damping: 12, stiffness: 180 }),
        )
      : withSpring(1, { damping: 12, stiffness: 180 });
  }, [scale, selected]);
  const stickerStyle = useAnimatedStyle(() => ({
    opacity: dimmed ? 0.4 : 1,
    transform: [{ translateY: selected ? -2 : 0 }, { scale: scale.value }],
  }));

  return (
    <Animated.View className="items-center" style={stickerStyle}>
      <Image
        testID={`rating-${verdict}-sticker`}
        source={RATING_STICKERS[verdict]}
        style={{ width: 48, height: 48 }}
        contentFit="contain"
        accessibilityElementsHidden
      />
      <Text className="mt-1 text-xs text-ink-soft">{label}</Text>
    </Animated.View>
  );
}

function AmbientGlow({ testID }: { testID?: string }) {
  return (
    <View testID={testID} pointerEvents="none" style={{ position: 'absolute' }}>
      <Svg width={GLOW_SIZE} height={GLOW_SIZE}>
        <Defs>
          <RadialGradient id="reveal-ambient-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors['peach-highlight']} stopOpacity={0.5} />
            <Stop offset="100%" stopColor={colors['peach-highlight']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={GLOW_SIZE / 2} cy={GLOW_SIZE / 2} r={GLOW_SIZE / 2} fill="url(#reveal-ambient-glow)" />
      </Svg>
    </View>
  );
}

export function groundInsetForSource(sourceWidth: number, sourceHeight: number): number {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight)) return 0;
  if (sourceWidth <= 0 || sourceHeight <= 0) return 0;
  const scale = Math.min(REVEAL_SIZE / sourceWidth, REVEAL_SIZE / sourceHeight);
  return Math.max(0, (REVEAL_SIZE - sourceHeight * scale) / 2);
}

function ContactShadow({ testID, groundInset }: { testID?: string; groundInset: number }) {
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={{ position: 'absolute', bottom: groundInset - CONTACT_SHADOW_HEIGHT / 2 }}
    >
      <Svg width={CONTACT_SHADOW_WIDTH} height={CONTACT_SHADOW_HEIGHT}>
        <Defs>
          <RadialGradient id="reveal-contact-shadow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={colors['brand-peach']} stopOpacity={0.35} />
            <Stop offset="100%" stopColor={colors['brand-peach']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={CONTACT_SHADOW_WIDTH / 2}
          cy={CONTACT_SHADOW_HEIGHT / 2}
          rx={CONTACT_SHADOW_WIDTH / 2}
          ry={CONTACT_SHADOW_HEIGHT / 2}
          fill="url(#reveal-contact-shadow)"
        />
      </Svg>
    </View>
  );
}

function ImageShimmer({ testID }: { testID?: string }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: SHIMMER_CYCLE_MS, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.5, { duration: SHIMMER_CYCLE_MS, easing: Easing.inOut(Easing.ease) }),
      ),
      40,
      false,
    );
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          width: REVEAL_SIZE,
          height: REVEAL_SIZE,
          borderRadius: REVEAL_SIZE / 2,
          backgroundColor: colors.muted,
        },
      ]}
    />
  );
}

export function SingleReveal({
  jobId,
  portraitUrl,
  onRetake,
  onReadyChange,
  pendingShareChoice,
  onShareChoiceHandled,
}: SingleRevealProps) {
  const { t } = useTranslation();
  const { submit, submitted, errorKey: ratingErrorKey } = useRating();
  const [verdict, setVerdict] = useState<'legal' | 'ruim' | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [showNegativeFlow, setShowNegativeFlow] = useState(false);
  const [guidedRetryReason, setGuidedRetryReason] = useState<GuidedRetryReason | null>(null);
  const [declinedGuidedRetry, setDeclinedGuidedRetry] = useState(false);
  const [imageState, setImageState] = useState<ImageState>('loading');
  const [imageKey, setImageKey] = useState(0);
  const [groundInset, setGroundInset] = useState(0);
  const reduceMotion = useReduceMotion();
  const blockReviewPrompt = useReviewPromptGateStore((s) => s.blockReviewPrompt);
  const releaseReviewPrompt = useReviewPromptGateStore((s) => s.releaseReviewPrompt);
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');

  const shareStoriesRef = useRef<View>(null);
  const shareFeedRef = useRef<View>(null);
  const shareExecutor = useShareCorridorExecutor({ stories: shareStoriesRef, feed: shareFeedRef });

  const executeShareChoice = useCallback(
    (choice: ShareChoice) => {
      void shareExecutor.runFormat(choice.format, choice.intent, jobId);
    },
    [shareExecutor, jobId],
  );
  const executeShareChoiceRef = useRef(executeShareChoice);
  useEffect(() => {
    executeShareChoiceRef.current = executeShareChoice;
  });

  useEffect(() => {
    if (!pendingShareChoice) return;
    executeShareChoiceRef.current(pendingShareChoice);
    onShareChoiceHandled();
  }, [pendingShareChoice, onShareChoiceHandled]);

  useEffect(() => {
    onReadyChange?.(imageState === 'loaded');
  }, [imageState, onReadyChange]);

  const heroOpacity = useSharedValue(0);
  const heroScale = useSharedValue(0.5);
  const heroStyle = useAnimatedStyle(() => ({
    opacity: heroOpacity.value,
    transform: [{ scale: heroScale.value }],
  }));

  const trackedRevealRef = useRef<string | null>(null);
  useEffect(() => {
    if (imageState !== 'loaded') return;
    if (reduceMotion) {
      heroOpacity.value = withTiming(1, { duration: 300 });
      heroScale.value = 1;
    } else {
      heroOpacity.value = withTiming(1, { duration: 250 });
      heroScale.value = withSequence(
        withTiming(1.08, { duration: 400, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 200 }),
      );
    }

    if (trackedRevealRef.current === portraitUrl) return;
    trackedRevealRef.current = portraitUrl;
    trackWithSession('portrait_revealed', { generation_job_id: jobId });
    trackWithSession('rating_prompted', { generation_job_id: jobId });

    const timer = setTimeout(() => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }, reduceMotion ? 0 : HAPTIC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [imageState, jobId, portraitUrl, reduceMotion, heroOpacity, heroScale]);


  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t2) => t2 !== tag) : [...prev, tag]));
  }

  const lastRatingRef = useRef<{ verdict: 'legal' | 'ruim'; tags: string[] } | null>(null);

  function sendRating(payload: { verdict: 'legal' | 'ruim'; tags: string[] }) {
    if (!jobId) return;
    lastRatingRef.current = payload;
    void submit(jobId, { expression: 'heroi', ...payload });
  }

  function retryRating() {
    const last = lastRatingRef.current;
    if (!last) return;
    sendRating(last);
  }

  function handleLike() {
    if (!jobId) return;
    setVerdict('legal');
    releaseReviewPrompt(jobId);
    sendRating({ verdict: 'legal', tags: [] });
    void requestReviewForGesture('rating_positive', jobId);
  }

  function handleDislike() {
    if (!jobId) return;
    setVerdict('ruim');
    setShowNegativeFlow(true);
    blockReviewPrompt('negative-likeness', jobId);
  }

  function submitNegativeRating() {
    if (!jobId) return;
    sendRating({ verdict: 'ruim', tags });
    setGuidedRetryReason(likenessRetryReason(tags));
  }

  function handleImageLoad(event?: ImageLoadEventData) {
    setGroundInset(groundInsetForSource(event?.source?.width ?? 0, event?.source?.height ?? 0));
    setImageState('loaded');
  }

  function handleImageError() {
    setImageState('error');
  }

  function retryImageLoad() {
    setImageState('loading');
    setImageKey((key) => key + 1);
  }

  function openShareSheet(intent: 'share' | 'save') {
    router.push({
      pathname: '/share-format',
      params: { portraitUrl, jobId: jobId ?? undefined, intent },
    });
  }

  const showGuidedRetry =
    imageState === 'loaded' && guidedRetryReason !== null && !declinedGuidedRetry;

  return (
    <View
      className={cn('mt-2 w-full items-center', imageState === 'error' && 'flex-1')}
      testID="capture-reveal"
    >
      {imageState === 'loaded' ? (
        <>
          <Text role="title" testID="reveal-title">
            {t('reveal.title')}
          </Text>
          <Text className="mt-1 text-sm text-ink-soft" testID="reveal-subtitle">
            {t('reveal.subtitle', { name })}
          </Text>
        </>
      ) : null}

      {imageState === 'error' ? null : (
        <View
          testID="reveal-stage"
          className="mt-5 items-center justify-center"
          style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
        >
          <AmbientGlow testID="reveal-ambient-glow" />

          <View
            testID="reveal-hero-ground"
            className="items-center justify-center"
            style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
          >
            <ContactShadow testID="reveal-contact-shadow" groundInset={groundInset} />

            <Animated.View
              testID="reveal-hero"
              style={[heroStyle, { width: REVEAL_SIZE, height: REVEAL_SIZE }]}
            >
              <Image
                key={imageKey}
                testID="reveal-image"
                source={{ uri: portraitUrl }}
                style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
                contentFit="contain"
                onLoad={handleImageLoad}
                onError={handleImageError}
              />

              {imageState === 'loaded' ? (
                <View
                  pointerEvents="none"
                  className="absolute -bottom-1 -left-3"
                  testID="reveal-nino-peek"
                >
                  <NinoMascot size={72} pose="celebrating" />
                </View>
              ) : null}
            </Animated.View>
          </View>

          {imageState === 'loading' ? (
            <View style={{ position: 'absolute' }}>
              <ImageShimmer testID="reveal-shimmer" />
            </View>
          ) : null}
        </View>
      )}


      <View pointerEvents="none" style={{ position: 'absolute', left: -9999, top: -9999 }}>
        <ShareCard ref={shareStoriesRef} portraitUrl={portraitUrl} format="stories" />
        <ShareCard ref={shareFeedRef} portraitUrl={portraitUrl} format="feed" />
      </View>

      {imageState === 'loaded' ? (
        <View
          testID="reveal-actions-panel"
          className="mt-5 w-full flex-row items-center justify-center gap-3"
        >
          <Button
            testID="reveal-share"
            variant="secondary"
            icon="square.and.arrow.up"
            disabled={shareExecutor.busy}
            onPress={() => openShareSheet('share')}
            title={t('reveal.share')}
          />
          <Button
            testID="reveal-save"
            variant="secondary"
            icon="arrow.down.to.line"
            disabled={shareExecutor.busy}
            onPress={() => openShareSheet('save')}
            title={t('reveal.save')}
          />
        </View>
      ) : null}

      {imageState === 'loaded' && shareExecutor.saved ? (
        <Text testID="reveal-save-success" className="mt-2 text-center text-foreground">
          {t('reveal.saveSuccess')}
        </Text>
      ) : null}

      {imageState === 'loaded' && shareExecutor.error ? (
        <View className="mt-3 w-full items-center gap-3" testID="reveal-share-error-block">
          <Text testID="reveal-share-error" className="text-center text-destructive">
            {shareExecutor.error}
          </Text>
          {shareExecutor.deniedFormat ? (
            <Button
              testID="reveal-share-instead"
              disabled={shareExecutor.busy}
              onPress={() => void shareExecutor.runFormat(shareExecutor.deniedFormat!, 'share', jobId)}
              title={t('reveal.shareInstead')}
            />
          ) : null}
        </View>
      ) : null}

      {imageState === 'error' ? (
        <View
          className="mt-2 w-full flex-1 items-center justify-center px-4 pb-6 pt-3"
          testID="reveal-image-error"
        >
          <NinoGuide variant="stage" expression="desculpas" message={t('reveal.loadError')} />

          <View testID="reveal-recovery-surface" className="mt-5 w-full items-center gap-3">
            <Button
              testID="reveal-retry"
              variant="primary-gradient"
              size="lg"
              onPress={retryImageLoad}
              title={t('reveal.retry')}
            />
            <Pressable
              testID="reveal-retake"
              onPress={() => onRetake()}
              className="self-center px-5 py-3"
            >
              <Text className="text-sm font-semibold text-ink-soft">{t('reveal.retakePhoto')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {imageState === 'loaded' && submitted ? (
        <Text className="mt-5 font-semibold text-foreground" testID="rating-enviado">
          {t('rating.enviado')}
        </Text>
      ) : null}

      {showGuidedRetry && guidedRetryReason ? (
        <GuidedRetry
          reason={guidedRetryReason}
          jobId={jobId}
          onAccept={() => onRetake(guidedRetryReason)}
          onDecline={() => setDeclinedGuidedRetry(true)}
        />
      ) : null}

      {imageState === 'loaded' && declinedGuidedRetry ? (
        <Text className="mt-4 text-center text-sm text-ink-soft" testID="guided-retry-declined">
          {t('reveal.guidedRetry.declined')}
        </Text>
      ) : null}

      {imageState === 'loaded' && !submitted && !guidedRetryReason ? (
        <View className="mt-5 w-full items-center gap-3" testID="rating-block">
          <Text role="body">{t('rating.parece')}</Text>

          <View className="flex-row gap-8">
            <Pressable
              testID="rating-legal"
              onPress={handleLike}
              accessibilityLabel={t('rating.sticker.legal')}
              hitSlop={8}
              className="items-center"
            >
              <RatingSticker
                verdict="legal"
                label={t('rating.sticker.legal')}
                selected={verdict === 'legal'}
                dimmed={verdict !== null && verdict !== 'legal'}
              />
            </Pressable>
            <Pressable
              testID="rating-ruim"
              onPress={handleDislike}
              accessibilityLabel={t('rating.sticker.ruim')}
              hitSlop={8}
              className="items-center"
            >
              <RatingSticker
                verdict="ruim"
                label={t('rating.sticker.ruim')}
                selected={verdict === 'ruim'}
                dimmed={verdict !== null && verdict !== 'ruim'}
              />
            </Pressable>
          </View>

          {showNegativeFlow ? (
            <>
              <View className="flex-row flex-wrap justify-center gap-2" testID="rating-tags">
                {RATING_TAGS.map((tag) => (
                  <Chip
                    key={tag}
                    testID={`rating-tag-${tag}`}
                    label={t(`rating.tag.${tag}`)}
                    selected={tags.includes(tag)}
                    onPress={() => toggleTag(tag)}
                  />
                ))}
              </View>

              <Button
                testID="rating-submit"
                variant="secondary"
                onPress={submitNegativeRating}
                title={t('rating.enviar')}
              />
            </>
          ) : null}
        </View>
      ) : null}

      {imageState === 'loaded' && ratingErrorKey ? (
        <View className="mt-3 w-full" testID="rating-error-block">
          <Banner
            testID="rating-error"
            tone="error"
            message={t(ratingErrorKey)}
            action={{ label: t('rating.error.retry'), onPress: retryRating }}
          />
        </View>
      ) : null}


      {imageState === 'loaded' && !showGuidedRetry ? (
        <View className="mt-5 w-full">
          <Button
            testID="reveal-plan-cta"
            variant="primary-gradient"
            size="lg"
            onPress={() => router.push('/plan')}
            title={t('reveal.planCta', { name })}
          />
        </View>
      ) : null}

      {imageState === 'error' || showGuidedRetry ? null : (
        <Pressable testID="reveal-retake" onPress={() => onRetake()} className="mt-3">
          <Text className="text-sm font-semibold text-ink-soft">{t('reveal.retakePhoto')}</Text>
        </Pressable>
      )}
    </View>
  );
}
