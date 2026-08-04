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

// IDs padrão do RevenueCat pro pacote mensal/anual — usados quando `offerings` real existir
// (pós key do RevenueCat, gate do Paulo). Até lá, `purchasePackage` não encontra o pacote e
// no-opa silenciosamente (ver BillingProvider), então esta tela funciona como preview visual
// com produtos mock (docs/product/monetization.md), sem quebrar nada.
const PACKAGE_IDS: Record<PlanId, string> = { monthly: '$rc_monthly', annual: '$rc_annual' };

const BENEFIT_KEYS = ['hd', 'fullSet', 'drPet', 'perPet', 'costumes'] as const;

// #502: as quatro bordas, e é escape hatch declarado (`Screen`, prop `edges`). A rota do paywall
// nasce com `headerShown: false` no `(tabs)/(pet-profile)/_layout.tsx` — sem header nativo por
// cima, ninguém mais paga o inset do topo, e sem ele o ✕ nasce debaixo da status bar.
const PAYWALL_EDGES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * O paywall (spec-05). **DESTINO, nunca passagem** — `docs/product/monetization.md`, emenda
 * 2026-07-22, decisão 4: ele é o fim de um gesto voluntário do tutor, e por isso mora como push no
 * stack do Perfil (#502, lacuna §5.3 de `docs/design/navegacao.md`), com endereço permanente na
 * linha "Nino Pro". Nada aqui bloqueia o funil, e nada aqui cobra por cuidado: saúde é grátis.
 */
export function PaywallScreen() {
  const { t } = useTranslation();
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');
  // De QUAL porta o tutor veio. `docs/product/monetization.md` §7 registra que nenhum número de
  // conversão diz nada enquanto o paywall for inalcançável; agora que ele tem duas portas, o
  // evento precisa saber distingui-las — e isso é uma PROPRIEDADE do evento que já existe, não um
  // evento novo ao lado dele.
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

  // Entitlement Pro ativo (compra ou restore, mesmo caminho) fecha o paywall — única saída "de
  // sucesso", sem duplicar a navegação em cada fluxo.
  useEffect(() => {
    if (isPro) leave();
  }, [isPro]);

  const monthlyPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === PACKAGE_IDS.monthly,
  );
  const annualPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === PACKAGE_IDS.annual,
  );
  // Sem key ainda (offerings nunca carregou) — único caso em que o preview de preço mock
  // (docs/product/monetization.md) é honesto. Assim que `offerings` existir, um pacote
  // ausente vira estado de erro, NUNCA um preço mock com botão habilitado (Sherlock #180:
  // anunciar preço que a loja não cobra é o pior tipo de bug de confiança).
  const noOfferingsConfigured = !loading && offerings == null;
  const selectedPackage = selected === 'monthly' ? monthlyPackage : annualPackage;
  const canSubscribe = !loading && !noOfferingsConfigured && !!selectedPackage;

  function planDisplay(planId: PlanId, pkg: typeof monthlyPackage) {
    if (pkg) return { price: pkg.product.priceString, hint: undefined as string | undefined };
    if (noOfferingsConfigured) {
      return {
        price: t(`paywall.${planId}.price`),
        // O "economize ~50%" só é verdade pros valores mock — sem os dois preços reais da
        // loja não dá pra recalcular a economia.
        hint: planId === 'annual' ? t('paywall.annual.hint') : undefined,
      };
    }
    // offerings existe mas ESTE pacote não bate com nenhum identifier conhecido — erro de
    // catálogo/configuração, não preview. Nunca mostrar número aqui.
    return { price: t('paywall.unavailable'), hint: undefined };
  }

  const monthlyDisplay = planDisplay('monthly', monthlyPackage);
  const annualDisplay = planDisplay('annual', annualPackage);

  // spec-05 §3: o CTA nomeia o plano SELECIONADO. "Continuar" genérico deixava ambíguo o que o
  // toque compra, e ambiguidade num botão de cobrança é dark pattern por omissão.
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
      // Cancelamento do usuário já resolve `false` sem lançar (ver BillingProvider) — só chega
      // aqui erro de verdade (recusa do cartão, rede etc.), e o usuário precisa saber que a
      // cobrança NÃO passou (Sherlock #180).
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

      {/* ScrollView (#42, M26): o rodapé (restore/termos/cancelamento) precisa estar DENTRO do
          scroll, não só o miolo — senão continua preso fora da viewport em tela pequena/fonte
          grande, exatamente o cenário que motivou o fix (Sherlock, review #202). flexGrow:1 +
          space-between mantém o rodapé colado embaixo quando cabe (visual idêntico a fixo) e
          deixa rolar junto com o miolo quando não cabe. */}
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

          {/* spec-05 §2: o vão vazio entre preço e CTA vira palco. Arquétipos, NUNCA o pet do
              tutor — a regra de custo está escrita no topo de `ArchetypePreview`. */}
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
          {/* spec-05 §3: enquanto a loja não estiver ativa, o botão mudo vira aviso honesto. Sem
              fingir loja ativa, e sem countdown/escassez de nenhum tipo (M26). */}
          {noOfferingsConfigured ? (
            <Text role="caption" testID="paywall-coming-soon-note" className="text-center">
              {t('paywall.comingSoonNote')}
            </Text>
          ) : null}
          {/* O ÚNICO laranja da tela, e ele é gradiente porque o paywall é palco
              (`padroes-de-tela.md` §5, variante `primary-gradient`). */}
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

// #502 · A SAÍDA. Ela mudou junto com o endereço, e é o que a tripwire de
// `__tests__/aterrissagem-pos-funil.test.ts` mandava revisitar no dia em que o paywall ganhasse
// uma porta: as DUAS aterrissagens antigas eram `router.replace('/pet-profile')` hardcoded, resíduo
// da época em que esta tela era o fim do funil. Agora o paywall é push (balde 2), então a saída é
// o próprio caminho de volta — e quem chegou pela cota do Dr. Pet volta para a conversa, não para
// o Perfil de outra tab.
//
// Sem pilha (deep link `nino://paywall` em cold start) quem decide é o PORTÃO (`app/index.tsx`), o
// mesmo fecho que `screens/Plan` e `app/capture` usam: ele já sabe separar anônimo, autenticado sem
// pet e autenticado com pet. Escrever esses três ramos aqui seria a duplicação que a #486 consertou.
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
      {/* spec-05 §2: borda primary + CHECK. A borda sozinha é o único sinal de seleção em
          Android/web, onde `SFSymbol` não renderiza — por isso ela continua sendo a portadora, e o
          check é o reforço no iOS. */}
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
