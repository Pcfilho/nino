import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

export type ScreenVariant = 'scroll' | 'list' | 'form' | 'plain' | 'stage';

export interface ScreenProps {
  testID?: string;
  children: ReactNode;
  /**
   * Escolhido pelo que a tela FAZ, não pelo que ela parece
   * (`docs/design/padroes-de-tela.md` §3).
   */
  variant?: ScreenVariant;
  /** Ação fixa no rodapé, nunca rola com o conteúdo — regra 4 do #404. */
  footer?: ReactNode;
  scrollTestID?: string;
  /** Escape hatch declarado. Se você precisou disto, diga na PR por quê. */
  edges?: readonly Edge[];
  /** Classes extras no container de conteúdo. */
  className?: string;
}

// A régua do §2 (`docs/design/padroes-de-tela.md`): um padding horizontal, três gaps. O gap é o
// PAPEL do conteúdo, não o gosto da tela — bloco (`gap-5`) numa tela de conteúdo, item (`gap-3`)
// numa lista. Foi a ausência desta tabela que produziu 6 versões de safe-area, 3 de padding e 4 de
// gap medidas no §1 daquele doc.
const CONTENT_CLASSES: Record<ScreenVariant, string> = {
  scroll: 'gap-5 px-6 py-6',
  list: 'gap-3 px-6 py-4',
  form: 'gap-5 px-6 py-6',
  // `plain` não põe padding nenhum: a tela gerencia a própria rolagem (chat, câmera, scroll
  // invertido) e quem manda no respiro do conteúdo é o container dela, não este shell.
  plain: '',
  stage: 'gap-5 px-6 py-6',
};

// A borda de cima fica de FORA em tudo que vive sob header nativo: quem paga o inset do topo ali é
// o `contentInsetAdjustmentBehavior` do ScrollView (abaixo), e somar os dois empurraria o conteúdo
// duas vezes.
const UNDER_NATIVE_HEADER: readonly Edge[] = ['left', 'right', 'bottom'];

const DEFAULT_EDGES: Record<ScreenVariant, readonly Edge[]> = {
  scroll: UNDER_NATIVE_HEADER,
  list: UNDER_NATIVE_HEADER,
  form: UNDER_NATIVE_HEADER,
  plain: UNDER_NATIVE_HEADER,
  // `stage` é a única com as quatro bordas: palco não tem header nativo por cima (funil), então o
  // inset do topo não chega por mais ninguém.
  stage: ['top', 'right', 'bottom', 'left'],
};

// O par quente da §3.1 da direção (`direction-aconchego-v2.md`), hoje montado à mão em
// `capture.tsx` (reveal) e no `WelcomeStage`.
//
// O ÂNGULO é o VERTICAL do original colhido (`reveal-background`, 0,0 → 0,1) e não a diagonal do
// welcome — mesma lei do gradiente do `Button` (`button-classes.ts`): a colheita não pode mudar a
// aparência da origem sem ninguém decidir isso. E a diagonal do welcome não é um ângulo solto que
// se copia: ela vem casada com três paradas e um platô frio na metade de cima, medidos para não
// apagar a hairline do balão do Nino (`WelcomeStage.tsx`). Herdar só o ângulo herdaria o desenho
// sem a medida que o sustenta.
const STAGE_GRADIENT_COLORS = [colors.background, colors['paper-warm']] as const;
const STAGE_GRADIENT_START = { x: 0, y: 0 } as const;
const STAGE_GRADIENT_END = { x: 0, y: 1 } as const;

/**
 * O shell de tela, em cinco variantes (`docs/design/padroes-de-tela.md` §3).
 *
 * `footer` só existe nas três variantes com área rolável: ele nasceu para ESCAPAR do scroll (#404),
 * e em `plain`/`stage` não há scroll do qual escapar — ali a ação fixa é um filho com `mt-auto`.
 */
export function Screen({
  testID,
  children,
  variant = 'scroll',
  footer,
  scrollTestID,
  edges,
  className,
}: ScreenProps) {
  const resolvedEdges = edges ?? DEFAULT_EDGES[variant];
  const content = cn(CONTENT_CLASSES[variant], className);

  if (variant === 'stage') {
    return (
      // `style` e não `className`: LinearGradient é componente nativo de terceiro sem `cssInterop`
      // registrado neste repo, onde `className` é no-op silencioso (mesmo gotcha do `Button`). Ele
      // ENVOLVE a safe area em vez de ficar absoluto atrás dela porque full-bleed é o ponto: luz
      // que para na margem não é luz de ambiente, é um retângulo (`WelcomeStage.tsx`).
      <LinearGradient
        testID="screen-stage-gradient"
        colors={STAGE_GRADIENT_COLORS}
        start={STAGE_GRADIENT_START}
        end={STAGE_GRADIENT_END}
        style={{ flex: 1 }}
      >
        <SafeAreaView className={cn('flex-1', content)} edges={resolvedEdges} testID={testID}>
          {children}
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (variant === 'plain') {
    return (
      <SafeAreaView
        className={cn('flex-1 bg-background', content)}
        edges={resolvedEdges}
        testID={testID}
      >
        {children}
      </SafeAreaView>
    );
  }

  const scrollable = (
    <>
      <ScrollView
        testID={scrollTestID}
        // contentInsetAdjustmentBehavior (#186/#195): sem isso o ScrollView não recebe o inset do
        // header nativo (headerLargeTitle) e o conteúdo nasce atrás da status bar/nav bar — no
        // #195 o header ainda comia o toque do botão principal. Fica DENTRO do shell para que
        // nenhuma tela precise lembrar dele.
        contentInsetAdjustmentBehavior="automatic"
        // Só no formulário: é o toque que passa DIRETO para um campo/botão com o teclado aberto,
        // em vez de o primeiro toque servir só para fechar o teclado.
        keyboardShouldPersistTaps={variant === 'form' ? 'handled' : undefined}
        contentContainerClassName={content}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View className="gap-2 border-t border-border bg-background px-6 pb-2 pt-3">{footer}</View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={resolvedEdges} testID={testID}>
      {variant === 'form' ? (
        // #404 (padrão canônico de formulário, extraído no piloto WeightCurve para as outras 5
        // telas reaproveitarem): as 6 telas de formulário não tratavam teclado nenhuma, e o botão
        // "Salvar" rolava junto com o conteúdo. `KeyboardAvoidingView` envolve rolável + rodapé
        // juntos — no iOS o `padding` sobe os dois quando o teclado abre, então o rodapé nunca fica
        // atrás dele; no Android o `softwareKeyboardLayoutMode` padrão do Expo já é `resize` (não
        // declarado no app.json, é o default), que encolhe a janela sozinho — `behavior` undefined
        // lá evita duplicar o deslocamento que o próprio SO já faz.
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {scrollable}
        </KeyboardAvoidingView>
      ) : (
        scrollable
      )}
    </SafeAreaView>
  );
}
