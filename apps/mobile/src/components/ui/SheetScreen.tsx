import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from '@/lib/cn';

export interface SheetScreenProps {
  testID?: string;
  children: ReactNode;
  /** Ação do sheet, sempre no fim do empilhamento. */
  footer?: ReactNode;
  /** Classes extras no container de conteúdo. */
  className?: string;
}

/**
 * O respiro do rodapé (`pb-8` da §3.1) vive aqui, e não no className, porque ele é SOMADO ao inset:
 * `pb-8` mede a distância até a borda do sheet, não até a área segura, e foi por isso que no device
 * os botões nasciam sob o home indicator (#574).
 */
const BOTTOM_PADDING = 32;

/**
 * O conteúdo de um sheet (`docs/design/padroes-de-tela.md` §3.1). Fecha o par com o `_layout`: as
 * OPÇÕES do sheet (`presentation`, detentes, grabber) moram lá — lei do `navegacao.md` §4.2 e cerca
 * `check-sheet-presentation.js` —, o CONTEÚDO mora aqui.
 *
 * **Não** monta SafeAreaView de topo: o sheet nativo já resolve o topo, e foi essa duplicação que
 * produziu as quatro versões de padding medidas no §3.1. Também não tem `flex-1`: a receita padrão
 * é `fitToContents`, onde a altura é o conteúdo — quem precisa de altura fixa (detente explícita)
 * pede por `className`.
 */
export function SheetScreen({ testID, children, footer, className }: SheetScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      className={cn('gap-3 px-6 pt-4', className)}
      style={{ paddingBottom: insets.bottom + BOTTOM_PADDING }}
    >
      {children}
      {footer ? <View className="gap-2">{footer}</View> : null}
    </View>
  );
}
