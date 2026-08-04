import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { CartoonReasonStep, type RatingTag, SheetScreen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

/**
 * "Fazer outro cartoon" a partir do Perfil (#369) — a porta LOGADA do mesmo gesto que a casa
 * anônima abre pelo #347. Rota nativa `formSheet` `/new-cartoon` (#508, mesma receita de
 * `/another-cartoon` e `/consent`): apresentação mora em `src/app/_layout.tsx` (regra 8,
 * CLAUDE.md); `src/app/new-cartoon.tsx` só reexporta este componente.
 *
 * ⚠️ POR QUE AQUI NÃO EXISTE A PERGUNTA "DE QUEM" (decisão do Maestro na #369, registrada para
 * que ninguém leia isto como esquecimento e "conserte" duplicando o sheet do #347):
 *
 * O sheet de duas etapas do #347 existe para desambiguar de qual pet será o cartoon, e nasceu na
 * casa anônima justamente porque lá o app NÃO SABE a resposta. No perfil de um pet específico o
 * contexto já respondeu: o tutor está dentro do perfil daquele pet, e o `petId` viaja com a
 * navegação — não pela rota do sheet, ele nunca sai da tela de origem. Perguntar de novo seria
 * pedir um dado que já está na tela.
 *
 * O que sobra da spec é o ramo que ela já define para o caso "mesmo pet": perguntar o MOTIVO
 * reusando `RATING_TAGS` — e é literalmente o mesmo componente (`CartoonReasonStep`), não uma
 * segunda lista, para que a leitura do dado não dependa de qual porta o tutor tocou.
 *
 * Rota `formSheet`, não componente `visible` — sem callback de confirmação: o motivo escolhido é
 * gravado em `useSheetReturnStore.newCartoonAction` antes de `router.back()`, e o Perfil consome
 * o sinal no próprio foco (mesmo mecanismo do `/another-cartoon`), porque é ele quem tem o
 * `petId` para empilhar `/capture`.
 */
export function NewCartoonScreen() {
  const { t } = useTranslation();
  const { petName: rawPetName } = useLocalSearchParams<{ petName?: string }>();
  const petName = rawPetName ?? '';
  const completeNewCartoon = useSheetReturnStore((state) => state.completeNewCartoon);

  useEffect(() => {
    trackWithSession('new_cartoon_opened', { source: 'pet_profile' });
  }, []);

  function confirm(tags: RatingTag[]) {
    // `skipped` explícito, igual ao #347: "segui sem dizer nada" e "não havia tag que servisse"
    // precisam ser distinguíveis sem filtrar por tamanho de array.
    trackWithSession('new_cartoon_reason', { tags, skipped: tags.length === 0 });
    completeNewCartoon({ tags });
    router.back();
  }

  return (
    <SheetScreen testID="new-cartoon-screen">
      <CartoonReasonStep
        testIDPrefix="new-cartoon"
        question={t('petProfile.newCartoon.question', { name: petName })}
        hint={t('petProfile.newCartoon.hint')}
        continueLabel={t('petProfile.newCartoon.continue')}
        onConfirm={confirm}
      />
    </SheetScreen>
  );
}
