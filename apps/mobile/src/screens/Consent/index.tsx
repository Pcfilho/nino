import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import type { Consent } from '@nino/shared';

import { Button, SFSymbol, SheetScreen, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { CONSENT_POLICY_URL, CONSENT_POLICY_VERSION } from '@/lib/consent';
import { useConsentStore } from '@/stores/useConsentStore';
import { type ConsentSheetSource, useSheetReturnStore } from '@/stores/useSheetReturnStore';

const sources: readonly ConsentSheetSource[] = ['capture', 'onboarding'];

/**
 * Consentimento LGPD (#116) — rota nativa `formSheet` `/consent` (#338, spec-06 §6). Apresentação
 * mora em `src/app/_layout.tsx` (regra 8, CLAUDE.md); `src/app/consent.tsx` só reexporta este
 * componente (molde do `ShareFormatScreen`) — toda a lógica mora aqui.
 *
 * `source` diz qual tela abriu o sheet (`capture` ou `onboarding`) — cada uma reage diferente ao
 * retorno. O Consent aceito vai para `useConsentStore`; `consentResolution` é só o MARCADOR de
 * que a rota fechou e por qual porta — rotas `formSheet` não devolvem callback (mesmo padrão de
 * `/permission-warmup`).
 *
 * O aceite é ato EXPLÍCITO por obrigação legal: a foto vai para IA de terceiros, e a LGPD exige
 * consentimento específico — não deriva do "continuar" nem do prompt nativo de câmera do iOS
 * (aquele autoriza o app a usar a câmera, não o envio da imagem ao Gemini).
 *
 * `CONSENT_POLICY_URL` (`@/lib/consent`) aponta pra política real (`nino.pet/legal/privacidade`,
 * #544) — o domínio ainda não está registrado/deployado, então resolve em 404 até lá, não mais
 * no site de outra empresa. `CONSENT_POLICY_VERSION` segue placeholder — copy final é #51.
 */
export function ConsentScreen() {
  const { t } = useTranslation();
  const { source: rawSource } = useLocalSearchParams<{ source?: string }>();
  const source: ConsentSheetSource = sources.includes(rawSource as ConsentSheetSource)
    ? (rawSource as ConsentSheetSource)
    : 'capture';
  const setConsent = useConsentStore((state) => state.setConsent);
  const resolveConsent = useSheetReturnStore((state) => state.resolveConsent);
  const [checked, setChecked] = useState(false);

  // Ref, não state: fecha a janela entre dois toques no MESMO batch (state só muda no próximo
  // render). Sem ela, o segundo toque em "continuar" sobrescrevia o `acceptedAt` — registro legal
  // — com o carimbo do toque repetido, e duplicava `consent_accepted`.
  const acceptingRef = useRef(false);

  // A LEI (#116/#338): SEM CONSENT NÃO HÁ CAPTURA — vale também pro fechamento por GESTO do sheet
  // nativo, que desmonta a rota sem passar por `handleAccept`/`handleDecline`. `handled` é a rede:
  // sem ela, sair por gesto escaparia de `consent_declined` e deixaria a ação pendurada em
  // `/capture` (`@/lib/pendingConsentAction`) presa para sempre.
  const handled = useRef(false);

  useEffect(
    () => () => {
      if (handled.current) return;
      handled.current = true;
      trackWithSession('consent_declined', { policy_version: CONSENT_POLICY_VERSION });
      resolveConsent({ source, accepted: false });
    },
    [resolveConsent, source],
  );

  // consent_viewed dispara UMA vez, no mount — a rota só existe enquanto o sheet está em tela.
  const shownRef = useRef(false);
  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackWithSession('consent_viewed');
  }, []);

  const handleAccept = useCallback(() => {
    if (!checked || acceptingRef.current) return;
    acceptingRef.current = true;
    handled.current = true;
    // acceptedAt é o instante do gesto real, não o da montagem nem o do envio ao backend.
    const consent: Consent = {
      acceptedAt: new Date().toISOString(),
      policyVersion: CONSENT_POLICY_VERSION,
    };
    trackWithSession('consent_accepted', { policy_version: CONSENT_POLICY_VERSION });
    setConsent(consent);
    resolveConsent({ source, accepted: true });
    router.back();
  }, [checked, resolveConsent, setConsent, source]);

  // Recusar não deixa resíduo: nenhuma flag de "já recusou" — o CTA de origem volta a funcionar
  // no toque seguinte.
  const handleDecline = useCallback(() => {
    handled.current = true;
    trackWithSession('consent_declined', { policy_version: CONSENT_POLICY_VERSION });
    resolveConsent({ source, accepted: false });
    router.back();
  }, [resolveConsent, source]);

  // `SheetScreen` e não uma `View` à mão: o `pb-8` anterior media a distância até a BORDA do sheet e
  // não até a área segura, então no device os dois botões nasciam sob o home indicator (é o defeito
  // #574, e este sheet ficou de fora daquela varredura). O shell soma o inset.
  //
  // Sem `ScrollView`, e isso é escolha: a rota roda com `sheetAllowedDetents: 'fitToContents'`
  // (`_layout.tsx`), e `ScrollView` não tem altura intrínseca — foi assim que o CTA saiu do alcance
  // do toque no #508. Se o texto legal crescer a ponto de não caber, o conserto é detente explícita
  // na rota + rolagem aqui, os dois juntos, nunca só a rolagem.
  return (
    <SheetScreen
      testID="consent-sheet"
      footer={
        <>
          <Button
            testID="consent-continue"
            title={t('consent.continue')}
            disabled={!checked}
            onPress={handleAccept}
          />
          <Button
            testID="consent-not-now"
            variant="ghost"
            title={t('consent.notNow')}
            onPress={handleDecline}
          />
        </>
      }
    >
      {/* Texto de SISTEMA, não fala do Nino: o consent é obrigação legal e a voz aqui fica neutra
          (copy-voice §3). Por isso `role`, e nenhum balão. */}
      <Text role="heading">{t('consent.title')}</Text>
      <Text className="text-sm text-ink-soft">{t('consent.body')}</Text>
      <Text className="text-sm text-ink-soft">{t('consent.retention')}</Text>

      <Pressable
        accessibilityRole="link"
        testID="consent-policy-link"
        onPress={() => {
          void Linking.openURL(CONSENT_POLICY_URL).catch(() => undefined);
        }}
      >
        <Text className="text-sm font-semibold text-primary underline">
          {t('consent.policyLink')}
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        testID="consent-checkbox"
        onPress={() => setChecked((prev) => !prev)}
        className="flex-row items-center gap-3 pt-1"
      >
        <View
          className={cn(
            'h-6 w-6 items-center justify-center rounded border-2 border-border',
            checked ? 'bg-primary' : 'bg-background',
          )}
        >
          {checked ? (
            <SFSymbol
              name="checkmark"
              size={14}
              color={colors['primary-foreground']}
              fallback={<Text className="text-xs font-bold text-primary-foreground">✓</Text>}
            />
          ) : null}
        </View>
        <Text className="flex-1 text-sm">{t('consent.checkboxLabel')}</Text>
      </Pressable>
    </SheetScreen>
  );
}
