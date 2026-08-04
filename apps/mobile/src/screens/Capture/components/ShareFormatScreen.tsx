import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, SheetScreen, Text } from '@/components/ui';
import { type ShareIntent, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import type { ShareCardFormat } from './ShareCard';

/**
 * Sheet de escolha de formato do corredor de saída (#5/#157/#340) — rota nativa `formSheet`
 * `/share-format`. A apresentação mora em `src/app/_layout.tsx`.
 *
 * ⚠️ Esta tela NÃO chama `captureRef`/`Sharing`/`MediaLibrary` (#508). Ela só escolhe o FORMATO
 * (stories/feed) — a INTENÇÃO (compartilhar/salvar) já foi decidida na origem, no toque que abriu
 * esta rota, e chega aqui via `useLocalSearchParams`. Quem segura os `ShareCard` pré-renderizados
 * e executa a captura/compartilhamento é a ORIGEM (`SingleReveal` no reveal, `AnonHomeScreen` na
 * casa anônima) — mesmo mecanismo do `/pet-share-format` (ver `PetShareFormatScreen`).
 *
 * A razão não é estilo: suspendendo o `router.back()`, a folha nativa de compartilhar aparece
 * completa; com `back()` antes OU depois do `shareAsync`, ela morre — a UIKit descarta uma
 * apresentação feita durante o dismiss de outra, e o formSheet já está saindo no instante em que
 * a escolha é tocada. Só quem sobrevive ao fechamento do sheet (a origem) pode abrir a folha
 * depois. O motor da execução mora em `useShareCorridorExecutor`.
 *
 * Sem `GlassView` aqui dentro: o material do próprio formSheet É a superfície (nota
 * design-liquid-glass-nino-g, item 2).
 */
export function ShareFormatScreen() {
  const { t } = useTranslation();
  const { intent: intentParam } = useLocalSearchParams<{ intent?: string }>();
  const intent: ShareIntent = intentParam === 'save' ? 'save' : 'share';
  const completeShareChoice = useSheetReturnStore((state) => state.completeShareChoice);

  function choose(format: ShareCardFormat) {
    // Feedback tátil imediato no toque — a confirmação de sucesso/erro (outro haptic, na origem)
    // só existe depois que a captura/compartilhamento de fato roda, e isso pode levar um instante
    // depois deste sheet já ter fechado.
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    completeShareChoice({ format, intent });
    router.back();
  }

  // `SheetScreen` e não `p-5` à mão: o `p-5` media a distância até a BORDA do sheet, não até a área
  // segura, então "Cancelar" nascia sob o home indicator (o defeito #574, aqui pela porta do
  // formato). O shell soma o inset e traz o `px-6 pt-4` da §3.1.
  return (
    <SheetScreen
      testID="share-format-panel"
      footer={
        <>
          <Button
            testID="share-format-stories"
            onPress={() => choose('stories')}
            title={t('reveal.format.stories')}
          />
          <Button
            testID="share-format-feed"
            variant="secondary"
            onPress={() => choose('feed')}
            title={t('reveal.format.feed')}
          />
          <Button
            testID="share-format-cancel"
            variant="ghost"
            onPress={() => router.back()}
            title={t('common.cancel')}
          />
        </>
      }
    >
      <Text role="heading" className="text-center">
        {t(intent === 'save' ? 'reveal.savePanel.title' : 'reveal.sharePanel.title')}
      </Text>
    </SheetScreen>
  );
}
