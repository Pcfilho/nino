import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, NinoGuide, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { guidedRetryBodyKey, type GuidedRetryReason } from '@/lib/guidedRetry';

interface GuidedRetryProps {
  reason: GuidedRetryReason;
  /** Aceita: volta pra captura. A tentativa sai do balde de regeração (ver comentário abaixo). */
  onAccept: () => void;
  /** "Deixa assim": caminho de PRIMEIRA CLASSE, não beco. Fecha a oferta sem acusação pendente. */
  onDecline: () => void;
  jobId?: string | null;
}

/**
 * A segunda tentativa guiada (#342, spec-06 §9.4).
 *
 * O Nino assume o erro em duas falas: a primeira é a culpa ("essa não ficou boa mesmo"), a
 * segunda é o caminho (a dica específica de `guidedRetryReason`). Nenhuma delas manda o tutor
 * "tentar de novo" e pronto.
 *
 * **Balde de cota (#335):** a tentativa consome o de REGERAÇÃO, e isso é decidido no servidor,
 * não aqui. `generation.repository.ts` classifica o balde por `classifyGenerationBucket(já existe
 * job desta identidade)` — com o `anonSessionId` do Keychain estável entre tentativas
 * (`lib/anonSession.ts`), o primeiro job já está gravado e a segunda chamada cai em `regeneration`
 * sozinha. O cliente não tem (nem precisa de) parâmetro pra influenciar isso: `enqueueGeneration`
 * não aceita nenhum campo de balde.
 */
export function GuidedRetry({ reason, onAccept, onDecline, jobId }: GuidedRetryProps) {
  const { t } = useTranslation();

  const offeredRef = useRef(false);
  useEffect(() => {
    if (offeredRef.current) return;
    offeredRef.current = true;
    trackWithSession('guided_retry_offered', { reason, generation_job_id: jobId ?? null });
  }, [jobId, reason]);

  return (
    <View className="mt-5 w-full items-center gap-5" testID="guided-retry">
      <View className="w-full items-center" testID={`guided-retry-reason-${reason}`}>
        <NinoGuide
          testID="guided-retry-guide"
          variant="stage"
          expression="desculpas"
          message={t('reveal.guidedRetry.ownership')}
        />
      </View>

      <Text role="body" className="text-center" testID="guided-retry-hint">
        {t(guidedRetryBodyKey(reason))}
      </Text>

      <Button
        testID="guided-retry-accept"
        variant="primary-gradient"
        size="lg"
        onPress={() => {
          trackWithSession('guided_retry_accepted', { reason, generation_job_id: jobId ?? null });
          onAccept();
        }}
        title={t('reveal.guidedRetry.accept')}
      />

      {/* Saída visível (spec-06 §9.5): em nenhum momento a única porta é pra frente. */}
      <Pressable
        accessibilityRole="button"
        testID="guided-retry-decline"
        onPress={() => {
          trackWithSession('guided_retry_declined', { reason, generation_job_id: jobId ?? null });
          onDecline();
        }}
        className="items-center px-6 py-2"
      >
        <Text className="text-sm font-semibold text-ink-soft">
          {t('reveal.guidedRetry.decline')}
        </Text>
      </Pressable>
    </View>
  );
}
