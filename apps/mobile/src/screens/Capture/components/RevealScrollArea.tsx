import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';

/**
 * O corredor do reveal rola; o resto da captura não (#341).
 *
 * O reveal e o passo do nome não cabem juntos numa tela de 844pt, e não é por gordura: medido no
 * conteúdo final (#572), o reveal ocupa ~620pt do vão útil de 715pt e o passo do nome pede ~292pt.
 * A #572 encolheu o palco do herói de 432 para 240pt para que a PERGUNTA do Nino ("como o seu pet
 * se chama?") nascesse acima da dobra; os botões dela ainda pedem um gesto de rolagem. Sem este
 * `ScrollView` eles seriam INALCANÇÁVEIS — nada ali é `flex-1` depois que a imagem carrega, então
 * os filhos não encolhem — e, como o signup depende do passo do nome ter terminado, um nome
 * inalcançável tornaria o **signup inteiro** inalcançável.
 *
 * `KeyboardAvoidingView` está junto pelo outro lado do mesmo problema: com o teclado aberto sobre
 * um layout que já estava no limite, os botões somem de novo.
 *
 * Fora do reveal a captura é devolvida INTACTA (Fragment, sem view nova): a entrada do funil e a
 * espera usam `flex-1` + `mt-auto` para grudar os CTAs no rodapé, e isso depende de a tela ter
 * altura fixa. Envolver os dois casos no mesmo scroll quebraria o layout da entrada do funil.
 */
export function RevealScrollArea({ scroll, children }: { scroll: boolean; children: ReactNode }) {
  if (!scroll) return <>{children}</>;

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        testID="capture-reveal-scroll"
        className="flex-1"
        contentContainerClassName="grow pb-6"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
