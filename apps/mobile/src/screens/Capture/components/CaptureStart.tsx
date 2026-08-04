import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Chip, NinoGuide } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import { guidedRetryBodyKey, type GuidedRetryReason } from '@/lib/guidedRetry';

import { GenerationErrorBanner } from './GenerationErrorBanner';

// Dicas de foto pré-câmera (spec-06 §3) — chips-ícone curtos, sem repetir o emoji do CTA.
const CAPTURE_TIPS = [
  { key: 'light', emoji: '☀️' },
  { key: 'front', emoji: '👀' },
  { key: 'face', emoji: '🐾' },
] as const;

interface CaptureStartProps {
  guidedHint: GuidedRetryReason | null;
  permissionDenied: boolean;
  /** Falha degradada em BANNER (#344) — as outras duas apresentações têm tela própria. */
  bannerError: NonNullable<ReturnType<typeof useGeneration>['error']> | null;
  onRetryGeneration: () => void;
  /** Os três já chegam embrulhados no gate de consent (`runWithConsent`) pela tela. */
  onTakePhoto: () => void;
  onPickPhoto: () => void;
  onDevGenerate: (mode: 'single' | 'set') => void;
}

/**
 * A entrada do funil (spec-06 §3): o Nino convida, três dicas dizem o que faz uma foto boa, e o
 * rodapé carrega os dois caminhos de captura.
 *
 * #590 — o mascote de 104pt morreu aqui. Ele era um tamanho fora do censo do canon (inline 88 ·
 * stage 160 · herói 176-234) e vinha com um balão montado à mão (`rounded-card bg-muted`). Os
 * dois problemas eram o mesmo problema: mascote-com-fala É o `NinoGuide`, e o `stage` do canon
 * (`nino-guide.md` §2.2) já resolve tamanho, sombra de contato e balão. A tela pede uma foto —
 * pela lei do anfitrião ela FALA, e fala mora em balão, igual ao welcome (#604).
 */
export function CaptureStart({
  guidedHint,
  permissionDenied,
  bannerError,
  onRetryGeneration,
  onTakePhoto,
  onPickPhoto,
  onDevGenerate,
}: CaptureStartProps) {
  const { t } = useTranslation();

  return (
    <>
      <View className="flex-1 items-center justify-center gap-5" testID="capture-mascot-hint">
        <NinoGuide
          testID="capture-hint-guide"
          variant="stage"
          expression="resting"
          message={t(guidedHint ? guidedRetryBodyKey(guidedHint) : 'capture.mascotHint')}
        />
        {/* Chip estático (sem `onPress`): etiqueta, não seleção. O emoji entra no rótulo e o
            `icon` fica vazio — "ícone OU emoji, nunca os dois" (spec-06 §7). */}
        <View className="flex-row flex-wrap justify-center gap-2" testID="capture-tips">
          {CAPTURE_TIPS.map((tip) => (
            <Chip
              key={tip.key}
              testID={`capture-tip-${tip.key}`}
              label={`${tip.emoji} ${t(`capture.tip.${tip.key}`)}`}
            />
          ))}
        </View>
      </View>

      <View className="mt-auto gap-3">
        {bannerError ? (
          <GenerationErrorBanner error={bannerError} onRetry={onRetryGeneration} />
        ) : null}
        {permissionDenied ? (
          <Banner
            testID="capture-permission-denied"
            tone="error"
            message={t('capture.permissionDenied')}
          />
        ) : null}

        <Button
          testID="capture-camera"
          size="lg"
          icon="camera.fill"
          title={t('capture.takePhoto')}
          onPress={onTakePhoto}
        />

        {/* #470: o hairline do `secondary` é `ink-mute` e não `border-border` — o padrão mede
            1.23:1 sobre o papel, abaixo do piso 3:1 do WCAG 1.4.11 pra limite de componente.
            Vive no `Button` desde a colheita; a cerca segue em button-classes.test.ts. */}
        <Button
          testID="capture-library"
          variant="secondary"
          size="lg"
          icon="photo.on.rectangle"
          title={t('capture.pickPhoto')}
          onPress={onPickPhoto}
        />

        {__DEV__ ? (
          <>
            <Button
              testID="dev-generate"
              variant="secondary"
              title={t('capture.devGenerate')}
              onPress={() => onDevGenerate('single')}
            />
            <Button
              testID="dev-generate-set"
              variant="secondary"
              title={t('capture.devGenerateSet')}
              onPress={() => onDevGenerate('set')}
            />
          </>
        ) : null}
      </View>
    </>
  );
}
