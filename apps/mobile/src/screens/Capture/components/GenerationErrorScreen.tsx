import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Screen, Text } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import type { classifyGenerationDegradedState } from '@/lib/generationErrors';
import { cn } from '@/lib/cn';

import { CaptureHeader } from './CaptureHeader';

type DegradedState = ReturnType<typeof classifyGenerationDegradedState>;

interface GenerationErrorScreenProps {
  error: NonNullable<ReturnType<typeof useGeneration>['error']>;
  degraded: DegradedState;
  copiedRequestId: string | null;
  onCopyRequestId: (requestId: string) => void;
  onRetry: () => void;
  /** Volta pro estado idle; recebe a razão do guard quando a FOTO é a causa (#342). */
  onReset: (guidedRetryReason?: DegradedState['guidedRetryReason']) => void;
  onExit: () => void;
  exitLabel: string;
  title: string;
}

/**
 * A tela cheia dos estados degradados de geração (#344/#388).
 *
 * Ela existe como retorno separado porque o funil inteiro sai de cena: sem cartoon e sem captura,
 * o que resta é o Nino explicando o muro que o tutor bateu. As três apresentações (`mascot`,
 * `banner`, `system`) são cercadas em `capture.test.tsx`; `banner` NÃO passa por aqui — ele
 * convive com a captura, na `CaptureStart`.
 *
 * #371: a saída aparece aqui também, e é o estado em que ela mais importa: nas paredes de cota o
 * outro botão diz "voltar para a captura", que aponta para DENTRO. Quem estourou a cota do dia
 * não quer voltar para a captura, quer sair.
 */
export function GenerationErrorScreen({
  error,
  degraded,
  copiedRequestId,
  onCopyRequestId,
  onRetry,
  onReset,
  onExit,
  exitLabel,
  title,
}: GenerationErrorScreenProps) {
  const { t } = useTranslation();
  const systemError = degraded.presentation === 'system';

  return (
    // Mesmo `variant` do ramo feliz (`padroes-de-tela.md` §8.2: uma tela = um `Screen`, e os
    // ramos não trocam de shell) — trocar de shell entre ramos é o que faz a tela pular quando o
    // estado muda.
    <Screen
      variant="stage"
      testID={systemError ? 'generation-error-system-screen' : 'generation-error-mascot-screen'}
    >
      <CaptureHeader
        showExit
        showTitle
        onExit={onExit}
        exitLabel={exitLabel}
        title={title}
      />
      <View className="flex-1" testID="generation-error-content">
        <View
          className={cn('w-full items-center gap-3', systemError && 'flex-1 justify-center')}
          testID={`generation-error-state-${degraded.kind}`}
        >
          {degraded.titleKey ? (
            <Text testID="generation-error-title" role="title" className="text-center">
              {t(degraded.titleKey)}
            </Text>
          ) : null}
          {systemError ? (
            <Text role="body" className="text-center" testID="generation-error-system-copy">
              {t(degraded.bodyKey)}
            </Text>
          ) : (
            // #342: quando a FOTO é a causa, a razão específica vira testID. É o que prova, sem
            // enumerar códigos aqui, que os quatro guards falam diferente. Quem escolhe entre os
            // dois discursos é `guardRetryReason` (via `isGenerationGuardErrorCode`), não a tela.
            <View
              className="w-full items-center"
              testID={
                degraded.guidedRetryReason
                  ? `generation-error-guard-${degraded.guidedRetryReason}`
                  : 'generation-error-mascot'
              }
            >
              <NinoGuide
                testID="generation-error-guide"
                variant="stage"
                expression={degraded.expression}
                message={t(degraded.bodyKey)}
              />
            </View>
          )}
        </View>
        {error.requestId ? (
          <Pressable
            accessibilityRole="button"
            testID="generation-error-request-id"
            onPress={() => {
              const requestId = error.requestId;
              if (!requestId) return;
              onCopyRequestId(requestId);
            }}
            className="mt-5 items-center px-6 py-2"
          >
            <Text className="text-center text-sm text-foreground">
              {copiedRequestId === error.requestId
                ? t('generation.error.requestIdCopied')
                : t('generation.error.requestId', { id: error.requestId })}
            </Text>
          </Pressable>
        ) : null}
        <View className="mt-auto gap-3">
          {/* Retry só onde esperar/insistir tem chance real de resolver: cota estourada vira à
              meia-noite UTC, e um botão que só reprova é promessa quebrada (#344). */}
          {degraded.primaryAction === 'retry' ? (
            <Button
              testID="generation-error-retry"
              variant="primary-gradient"
              size="lg"
              onPress={onRetry}
              title={t('common.retry')}
            />
          ) : degraded.primaryAction === 'choose-photo' ? (
            <Button
              testID="generation-error-reset"
              variant="primary-gradient"
              size="lg"
              onPress={() => onReset(degraded.guidedRetryReason)}
              title={t('generation.error.chooseAnother')}
            />
          ) : (
            // Sem gradiente de propósito: "voltar para a captura" é a saída de uma parede que o
            // tutor não pode furar (cota do dia), não o gesto que a tela existe para pedir.
            <Button
              testID="generation-error-reset"
              size="lg"
              onPress={() => onReset()}
              title={t('generation.error.backToCapture')}
            />
          )}
          {degraded.showRetake ? (
            <Button
              testID="generation-error-retake"
              variant="ghost"
              onPress={() => onReset()}
              title={t('generation.error.chooseAnother')}
            />
          ) : null}
        </View>
      </View>
    </Screen>
  );
}
