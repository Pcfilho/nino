import { Image } from 'expo-image';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button } from '@/components/ui';
import type { LocalCartoon } from '@/lib/localCartoon';
import { ShareCard } from '@/screens/Capture/components/ShareCard';
import type { ShareCorridorExecutor } from '@/screens/Capture/components/useShareCorridorExecutor';

export interface CartoonShowcaseProps {
  cartoon: LocalCartoon;
  executor: ShareCorridorExecutor;
  /** Os `ShareCard` fora da tela vivem AQUI, mas as refs nascem na tela: é ela que sobrevive ao
   * fechamento do sheet `/share-format` e executa a escolha (#508). */
  storiesRef: RefObject<View | null>;
  feedRef: RefObject<View | null>;
  onOpenShareFormat: (intent: 'share' | 'save') => void;
}

/**
 * O cartoon e o que dá pra fazer com ele. **#340 é a lei deste arquivo: compartilhar e salvar são
 * LIVRES, sem conta.** Nada aqui consulta sessão, entitlement ou paywall, e nenhuma copy condiciona
 * os dois gestos a criar conta. O print é o canal de aquisição (spec-06 §9.4/§11.5); cobrar pedágio
 * nele mata o motor viral e o tutor contorna com screenshot de qualquer jeito.
 *
 * Os dois botões são `secondary` porque o laranja da tela pertence ao "Fazer outro" — hierarquia,
 * não pedágio.
 */
export function CartoonShowcase({
  cartoon,
  executor,
  storiesRef,
  feedRef,
  onOpenShareFormat,
}: CartoonShowcaseProps) {
  const { t } = useTranslation();

  return (
    <View className="w-full gap-5">
      <Image
        testID="anon-home-cartoon"
        source={{ uri: cartoon.uri }}
        contentFit="contain"
        accessibilityLabel={t('anonHome.cartoonAlt')}
        // Dimensão de `expo-image` por `style`, mesma convenção do reveal (`SingleReveal.tsx`): o
        // componente é nativo e não passa pelo interop do NativeWind, então className de tamanho
        // aqui não teria efeito.
        style={{ width: '100%', aspectRatio: 1, borderRadius: 24 }}
      />

      {/* #508: os dois `ShareCard` (com watermark) ficam pré-renderizados fora da tela enquanto o
          cartoon existe — não só enquanto o sheet de formato está aberto. É o que garante que
          `captureRef` encontra o mesmo card renderizado quando a escolha volta do sheet, já
          fechado (ver `useShareCorridorExecutor`). */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -9999, top: -9999 }}>
        <ShareCard ref={storiesRef} portraitUrl={cartoon.uri} format="stories" />
        <ShareCard ref={feedRef} portraitUrl={cartoon.uri} format="feed" />
      </View>

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            testID="anon-home-share"
            variant="secondary"
            title={t('anonHome.share')}
            disabled={executor.busy}
            onPress={() => onOpenShareFormat('share')}
          />
        </View>
        <View className="flex-1">
          <Button
            testID="anon-home-save"
            variant="secondary"
            title={t('anonHome.save')}
            disabled={executor.busy}
            onPress={() => onOpenShareFormat('save')}
          />
        </View>
      </View>

      {/* #508 — a execução mudou de casa (do sheet, já fechado, pra tela), e o feedback de
          resultado muda de casa junto: o sheet não existe mais quando o resultado chega. */}
      {executor.saved ? (
        <Banner tone="success" testID="anon-home-save-success" message={t('reveal.saveSuccess')} />
      ) : null}

      {executor.error ? (
        <Banner
          tone="error"
          testID="anon-home-share-error"
          message={executor.error}
          // A ação some enquanto uma tentativa está em voo: o `Banner` não tem estado
          // desabilitado, e um segundo toque durante a captura dispararia dois compartilhamentos
          // (era o que o `disabled` do botão antigo segurava).
          action={
            executor.deniedFormat && !executor.busy
              ? {
                  label: t('reveal.shareInstead'),
                  onPress: () =>
                    void executor.runFormat(executor.deniedFormat!, 'share', cartoon.jobId),
                }
              : undefined
          }
        />
      ) : null}
    </View>
  );
}
