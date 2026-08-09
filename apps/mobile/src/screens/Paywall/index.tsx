import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { useBilling } from '@/billing/BillingProvider';
import { Banner, Button, Screen, SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { NINO_SUBSCRIPTION_TERMS_URL } from '@/lib/webOrigin';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { ArchetypePreview } from './components/ArchetypePreview';

type PlanId = 'monthly' | 'annual';

const PACKAGE_IDS: Record<PlanId, string> = { monthly: '$rc_monthly', annual: '$rc_annual' };

const BENEFIT_KEYS = ['hd', 'fullSet', 'drPet', 'perPet', 'costumes'] as const;

const PAYWALL_EDGES = ['top', 'right', 'bottom', 'left'] as const;

export function PaywallScreen() {
  const { t } = useTranslation();
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');
  const { source } = useLocalSearchParams<{ source?: string }>();
  const { isPro, loading, offerings, purchasePackage, restorePurchases } = useBilling();
  const [selected, setSelected] = useState<PlanId>('annual');
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [purchaseError, setPurchaseError] = useState(false);
  const [restoreError, setRestoreError] = useState(false);

  const trackedRef = useRef(false);
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    trackWithSession('paywall_shown', { source: source ?? 'direct' });
  }, [source]);

  useEffect(() => {
    if (isPro) leave();
  }, [isPro]);

  const monthlyPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === PACKAGE_IDS.monthly,
  );
  const annualPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === PACKAGE_IDS.annual,
  );
  const noOfferingsConfigured = !loading && offerings == null;
  const selectedPackage = selected === 'monthly' ? monthlyPackage : annualPackage;
  const canSubscribe = !loading && !noOfferingsConfigured && !!selectedPackage;

  function planDisplay(planId: PlanId, pkg: typeof monthlyPackage) {
    if (pkg) return { price: pkg.product.priceString, hint: undefined as string | undefined };
    if (noOfferingsConfigured) {
      return {
        price: t(`paywall.${planId}.price`),
        hint: planId === 'annual' ? t('paywall.annual.hint') : undefined,
      };
    }
    return { price: t('paywall.unavailable'), hint: undefined };
  }

  const monthlyDisplay = planDisplay('monthly', monthlyPackage);
  const annualDisplay = planDisplay('annual', annualPackage);

  const subscribeLabel = loading
    ? t('app.loading')
    : noOfferingsConfigured
      ? t('paywall.comingSoon')
      : !selectedPackage
        ? t('paywall.unavailable')
        : t('paywall.subscribePlan', { plan: t(`paywall.${selected}.label`) });

  function selectPlan(planId: PlanId) {
    setPurchaseError(false);
    setSelected(planId);
  }

  function dismiss() {
    trackWithSession('paywall_dismissed', { plan: selected, source: source ?? 'direct' });
    leave();
  }

  async function subscribe() {
    if (!selectedPackage) return;
    setPurchasing(true);
    setPurchaseError(false);
    try {
      await purchasePackage(PACKAGE_IDS[selected]);
    } catch {
      setPurchaseError(true);
    } finally {
      setPurchasing(false);
    }
  }

  async function restore() {
    setRestoring(true);
    setRestoreError(false);
    try {
      await restorePurchases();
    } catch {
      setRestoreError(true);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Screen variant="plain" edges={PAYWALL_EDGES} className="px-6 pb-6" testID="paywall-screen">
      <View className="h-11 flex-row items-center justify-end">
        <Pressable
          testID="paywall-dismiss"
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel={t('paywall.dismiss')}
          className="h-11 w-11 items-center justify-center"
        >
          <SFSymbol
            name="xmark"
            color={colors['muted-foreground']}
            fallback={<Text className="text-lg text-muted-foreground">✕</Text>}
          />
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-5">
          <View className="gap-2">
            <Text role="display" className="text-center">
              {t('paywall.title', { name })}
            </Text>
            <Text className="text-center text-base text-muted-foreground">
              {t('paywall.subtitle')}
            </Text>
          </View>

          <ArchetypePreview caption={t('paywall.previewCaption')} />

          <View className="gap-3">
            {BENEFIT_KEYS.map((key) => (
              <View key={key} className="flex-row items-center gap-3" testID={`paywall-benefit-${key}`}>
                <SFSymbol
                  name="checkmark.seal.fill"
                  color={colors.primary}
                  fallback={<Text className="text-foreground">✓</Text>}
                />
                <Text className="flex-1 text-foreground">{t(`paywall.benefit.${key}`)}</Text>
              </View>
            ))}
          </View>

          <View className="flex-row gap-3">
            <PlanOption
              id="monthly"
              selected={selected === 'monthly'}
              onPress={() => selectPlan('monthly')}
              label={t('paywall.monthly.label')}
              price={monthlyDisplay.price}
              unavailable={!monthlyPackage && !noOfferingsConfigured}
            />
            <PlanOption
              id="annual"
              selected={selected === 'annual'}
              onPress={() => selectPlan('annual')}
              label={t('paywall.annual.label')}
              price={annualDisplay.price}
              hint={annualDisplay.hint}
              unavailable={!annualPackage && !noOfferingsConfigured}
            />
          </View>

          {purchaseError ? (
            <Banner tone="error" testID="paywall-purchase-error" message={t('paywall.purchaseError')} />
          ) : null}
          {restoreError ? (
            <Banner tone="error" testID="paywall-restore-error" message={t('paywall.restoreError')} />
          ) : null}
        </View>

        <View className="gap-2 pt-5">
          {noOfferingsConfigured ? (
            <Text role="caption" testID="paywall-coming-soon-note" className="text-center">
              {t('paywall.comingSoonNote')}
            </Text>
          ) : null}
          <Button
            testID="paywall-subscribe"
            variant="primary-gradient"
            title={subscribeLabel}
            loading={purchasing}
            disabled={!canSubscribe}
            onPress={() => void subscribe()}
          />
          <Button
            testID="paywall-dismiss-link"
            variant="ghost"
            title={t('paywall.dismiss')}
            onPress={dismiss}
          />
          <Pressable testID="paywall-restore" disabled={restoring} onPress={() => void restore()}>
            <Text className="text-center text-sm font-semibold text-muted-foreground">
              {restoring ? t('paywall.restoring') : t('paywall.restore')}
            </Text>
          </Pressable>
          <Pressable
            testID="paywall-terms"
            onPress={() => {
              void Linking.openURL(NINO_SUBSCRIPTION_TERMS_URL).catch(() => undefined);
            }}
          >
            <Text className="text-center text-xs font-semibold text-primary underline">
              {t('paywall.termsLink')}
            </Text>
          </Pressable>
          <Text className="text-center text-xs text-muted-foreground">{t('paywall.cancelNote')}</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

function leave() {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace('/');
}

function PlanOption({
  id,
  selected,
  onPress,
  label,
  price,
  hint,
  unavailable,
}: {
  id: PlanId;
  selected: boolean;
  onPress: () => void;
  label: string;
  price: string;
  hint?: string;
  unavailable?: boolean;
}) {
  return (
    <Pressable
      testID={`paywall-plan-${id}`}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'flex-1 items-center rounded-card border bg-card px-4 py-5',
        selected ? 'border-primary' : 'border-border',
      )}
      style={{ borderCurve: 'continuous' }}
    >
      <View className="h-5">
        {selected ? (
          <SFSymbol testID={`paywall-plan-${id}-check`} name="checkmark.circle.fill" size={18} color={colors.primary} />
        ) : null}
      </View>
      <Text className="font-bold text-foreground">{label}</Text>
      <Text className={cn('mt-1 text-sm', unavailable ? 'text-muted-foreground' : 'text-foreground')}>
        {price}
      </Text>
      {hint ? <Text className="mt-1 text-center text-xs text-muted-foreground">{hint}</Text> : null}
    </Pressable>
  );
}
