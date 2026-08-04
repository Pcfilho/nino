import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, CartoonReasonStep, type RatingTag, SheetScreen, Text } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { type AnotherCartoonSubject, useSheetReturnStore } from '@/stores/useSheetReturnStore';

export type { AnotherCartoonSubject, RatingTag };

/**
 * Sheet do "Fazer outro" (#347, spec-06 §9.6) — pergunta **de quem** ANTES de **por quê**.
 *
 * ⚠️ A ORDEM É A DECISÃO, não um detalhe de layout. Quem "simplificar" isto para uma tela só,
 * ou puxar o motivo para a frente, reintroduz a decisão RECUSADA §11.6. O motivo:
 *
 * "Fazer outro" tem pelo menos dois motivos OPOSTOS. Um é insatisfação ("não ficou parecido").
 * O outro é encantamento ("quero um do meu gato também"). Abrir com "não gostou da primeira
 * geração?" PLANTA uma insatisfação que não existia no segundo caso, estraga o momento de quem
 * só queria mais um cartoon, e contamina o dado: pergunta que sugere a própria resposta é
 * pesquisa ruim. Só o ramo "do mesmo pet" pode falar em melhorar, porque só ali o tutor já
 * disse que o cartoon é sobre o MESMO bicho.
 *
 * Bônus que a ordem certa dá de graça: "de outro pet" passa a MEDIR quantos tutores têm mais de
 * um pet, pergunta real já modelada no ADR 0003 (membership N:N). Por isso ela emite sinal
 * próprio (`multi_pet_signal`), e não só uma propriedade dentro do evento do funil.
 *
 * Cota: nada aqui informa balde ao servidor, e não precisa. `classifyGenerationBucket`
 * (apps/api/.../generation-budget.ts) decide server-side pela existência de job anterior da
 * identidade, e o `anonSessionId` é o mesmo do primeiro cartoon (SecureStore) — logo a geração
 * daqui cai em `regeneration` sozinha. O schema de enqueue não aceita campo de balde.
 *
 * Rota `formSheet` (ver `docs/design/native-ios-liquid-glass.md` §"Receita de formSheet"), não
 * componente `visible` — sem callback de confirmação: quem decidiu é gravado em
 * `useSheetReturnStore.anotherCartoonAction` antes do `router.back()`, e a casa anônima consome
 * o sinal no próprio foco (mesmo mecanismo do `/permission-warmup`). Cada abertura é uma
 * montagem nova, então "recomeçar em de quem" já é de graça — não sobrevive estado de uma
 * abertura anterior para resetar.
 */
export function AnotherCartoonScreen() {
  const { t } = useTranslation();
  const [step, setStep] = useState<'subject' | 'reason'>('subject');
  const completeAnotherCartoon = useSheetReturnStore((state) => state.completeAnotherCartoon);

  useEffect(() => {
    trackWithSession('another_cartoon_opened');
  }, []);

  function chooseSubject(subject: AnotherCartoonSubject) {
    trackWithSession('another_cartoon_subject', { subject });
    if (subject === 'other_pet') {
      // O sinal de múltiplos pets (ADR 0003). Evento próprio de propósito: é pergunta de
      // produto, não métrica do funil, e precisa ser contável sem depender de um filtro de
      // propriedade num evento que pode mudar de forma.
      trackWithSession('multi_pet_signal', { source: 'another_cartoon' });
      // Nenhuma pergunta de motivo aqui. Quem quer o cartoon do segundo pet não está
      // insatisfeito com o primeiro, e perguntar sugeriria que deveria estar.
      completeAnotherCartoon({ subject: 'other_pet', tags: [] });
      router.back();
      return;
    }
    setStep('reason');
  }

  function confirmSamePet(tags: RatingTag[]) {
    // `skipped` explícito: sem ele, "segui sem dizer nada" e "não havia tag que servisse" ficam
    // indistinguíveis de um funil que só conta eventos, e a leitura do dado exigiria filtro por
    // tamanho de array.
    trackWithSession('another_cartoon_reason', { tags, skipped: tags.length === 0 });
    completeAnotherCartoon({ subject: 'same_pet', tags });
    router.back();
  }

  // As duas escolhas são `secondary` e não uma `primary` + uma `secondary`: nenhuma das duas é "a
  // ação que a tela existe para pedir" (`padroes-de-tela.md` §5) — a tela existe para PERGUNTAR, e
  // destacar uma delas seria sugerir a resposta, que é a mesma contaminação que a ordem das
  // perguntas evita. O hairline `ink-mute` do #470 vem da variante, não mais de className à mão.
  return step === 'subject' ? (
    <SheetScreen
      testID="another-cartoon-subject"
      footer={
        <>
          <Button
            testID="another-cartoon-same-pet"
            variant="secondary"
            onPress={() => chooseSubject('same_pet')}
            title={t('anonHome.anotherSheet.subject.samePet')}
          />
          <Button
            testID="another-cartoon-other-pet"
            variant="secondary"
            onPress={() => chooseSubject('other_pet')}
            title={t('anonHome.anotherSheet.subject.otherPet')}
          />
        </>
      }
    >
      <Text role="heading">{t('anonHome.anotherSheet.subject.question')}</Text>
    </SheetScreen>
  ) : (
    // O passo do motivo é COMPARTILHADO com o CTA do Perfil (#369) — mesma lista de tags,
    // para que a leitura do dado não dependa de qual porta o tutor tocou. A pergunta "de
    // quem" fica aqui em cima, onde ela é necessária, e não desce para o componente.
    <SheetScreen testID="another-cartoon-reason-sheet">
      <CartoonReasonStep
        testIDPrefix="another-cartoon"
        question={t('anonHome.anotherSheet.reason.question')}
        hint={t('anonHome.anotherSheet.reason.hint')}
        continueLabel={t('anonHome.anotherSheet.reason.continue')}
        onConfirm={confirmSamePet}
      />
    </SheetScreen>
  );
}
