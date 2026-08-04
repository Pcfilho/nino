import type { ReactNode } from 'react';

import { Screen } from './Screen';

export interface FormScreenProps {
  testID?: string;
  /** Conteúdo rolável (campos, cards de contexto). */
  children: ReactNode;
  /** Ação fixa no rodapé (botão "Salvar") — regra 4 do #404: sempre alcançável, nunca rola com o resto. */
  footer?: ReactNode;
  scrollTestID?: string;
}

// Alias fino de `<Screen variant="form">` (`docs/design/padroes-de-tela.md` §3): as 12 telas que já
// usam `FormScreen` não param de compilar por causa da PR do shell — migram por toque, não por
// sweep. O comportamento (KeyboardAvoidingView do #404, contentInsetAdjustmentBehavior do #186) e
// os comentários que o explicam moram no `Screen`, onde ele agora acontece.
//
// A superfície continua sendo só a de hoje, de propósito: quem precisar de `className`/`edges`
// migra para o `Screen`, que é justamente o toque que esvazia este arquivo.
export function FormScreen(props: FormScreenProps) {
  return <Screen variant="form" {...props} />;
}
