import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, SheetScreen, Text } from '@/components/ui';
import type { ShareCardFormat } from '@/screens/Capture/components/ShareCard';
import { type PetShareTemplate, useSheetReturnStore } from '@/stores/useSheetReturnStore';

/**
 * Sheet de formato do PetShare (#3/#340) — rota nativa `formSheet` `/pet-share-format`. Antes era
 * `SharePickerSheet`, componente in-screen controlado pela prop `visible`: tinha o look de sheet,
 * não tinha detente, grabber, arrastar-pra-fechar, safe area nem o material do sistema (mesmo
 * defeito medido em `/share-format`, #508). A apresentação mora em `src/app/_layout.tsx`;
 * `src/app/pet-share-format.tsx` só reexporta este componente.
 *
 * Escolhe só o FORMATO (stories/feed) — o TEMPLATE (identity/birthday) já foi decidido na
 * origem, no toque que abriu esta rota, e chega aqui via `useLocalSearchParams`.
 *
 * ⚠️ Esta tela NÃO renderiza `PetShareCard` nem chama `captureRef`/`Sharing`. Quem segura os
 * refs dos dois templates é `PetShareScreen` (origem) — ela os pré-renderiza fora da tela pelo
 * tempo de vida INTEIRO da tela, independente deste sheet estar aberto. Fazer a captura aqui
 * dentro exigiria remontar o card (outra instância, outro ref) só para esta escolha, e o
 * arquivo compartilhado deixaria de ser garantidamente "o mesmo card renderizado" que a #340
 * promete. Por isso a escolha (template + formato) só é GRAVADA aqui —
 * `useSheetReturnStore.petShareChoice` — e quem executa o compartilhamento é a origem, no
 * próprio foco (mesmo mecanismo do `/another-cartoon`, #347).
 */
export function PetShareFormatScreen() {
  const { t } = useTranslation();
  const { template: rawTemplate } = useLocalSearchParams<{ template?: string }>();
  const template: PetShareTemplate = rawTemplate === 'birthday' ? 'birthday' : 'identity';
  const completePetShareChoice = useSheetReturnStore((state) => state.completePetShareChoice);

  function choose(format: ShareCardFormat) {
    completePetShareChoice({ template, format });
    router.back();
  }

  // Mesmo corpo do irmão `/share-format` (`ShareFormatScreen`), e agora literalmente o mesmo shell:
  // as três pílulas eram `Pressable` montadas à mão aqui, com `bg-muted` no lugar do `secondary` do
  // DS, e o `p-5` media até a BORDA do sheet — "Cancelar" nascia sob o home indicator (#574).
  return (
    <SheetScreen
      testID="pet-share-format-panel"
      footer={
        <>
          <Button
            testID="pet-share-format-stories"
            onPress={() => choose('stories')}
            title={t('reveal.format.stories')}
          />
          <Button
            testID="pet-share-format-feed"
            variant="secondary"
            onPress={() => choose('feed')}
            title={t('reveal.format.feed')}
          />
          <Button
            testID="pet-share-format-cancel"
            variant="ghost"
            onPress={() => router.back()}
            title={t('common.cancel')}
          />
        </>
      }
    >
      <Text role="heading" className="text-center">
        {t('reveal.sharePanel.title')}
      </Text>
    </SheetScreen>
  );
}
