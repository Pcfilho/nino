import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';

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
