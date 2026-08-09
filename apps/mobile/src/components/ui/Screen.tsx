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
  variant?: ScreenVariant;
  footer?: ReactNode;
  scrollTestID?: string;
  edges?: readonly Edge[];
  className?: string;
}

const CONTENT_CLASSES: Record<ScreenVariant, string> = {
  scroll: 'gap-5 px-6 py-6',
  list: 'gap-3 px-6 py-4',
  form: 'gap-5 px-6 py-6',
  plain: '',
  stage: 'gap-5 px-6 py-6',
};

const UNDER_NATIVE_HEADER: readonly Edge[] = ['left', 'right', 'bottom'];

const DEFAULT_EDGES: Record<ScreenVariant, readonly Edge[]> = {
  scroll: UNDER_NATIVE_HEADER,
  list: UNDER_NATIVE_HEADER,
  form: UNDER_NATIVE_HEADER,
  plain: UNDER_NATIVE_HEADER,
  stage: ['top', 'right', 'bottom', 'left'],
};

const STAGE_GRADIENT_COLORS = [colors.background, colors['paper-warm']] as const;
const STAGE_GRADIENT_START = { x: 0, y: 0 } as const;
const STAGE_GRADIENT_END = { x: 0, y: 1 } as const;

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
        contentInsetAdjustmentBehavior="automatic"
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
