import { render } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

const mockStackScreenOptions = jest.fn();

jest.mock('@expo-google-fonts/nunito-sans', () => ({
  NunitoSans_400Regular: 'NunitoSans_400Regular',
  NunitoSans_600SemiBold: 'NunitoSans_600SemiBold',
  NunitoSans_700Bold: 'NunitoSans_700Bold',
}));
jest.mock('@expo-google-fonts/quicksand', () => ({
  Quicksand_600SemiBold: 'Quicksand_600SemiBold',
  Quicksand_700Bold: 'Quicksand_700Bold',
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => undefined),
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: PropsWithChildren) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: PropsWithChildren) => children,
}));
jest.mock('@/providers/AppProviders', () => ({
  AppProviders: ({ children }: PropsWithChildren) => children,
}));
jest.mock('@/lib/navigationTheme', () => ({ ninoNavigationTheme: {} }));
jest.mock('@/screens/ErrorBoundary', () => ({ ErrorBoundary: () => null }));
jest.mock('expo-router', () => {
  const { View } = require('react-native');

  function Stack({ children, screenOptions }: PropsWithChildren<{ screenOptions?: object }>) {
    mockStackScreenOptions(screenOptions);
    return <View>{children}</View>;
  }
  function StackScreen() {
    return null;
  }
  function ThemeProvider({ children }: PropsWithChildren) {
    return children;
  }
  Stack.Screen = StackScreen;

  return {
    Stack,
    ThemeProvider,
  };
});

import RootLayout from '@/app/_layout';

describe('root navigation', () => {
  it('oculta o título textual do botão voltar em todas as rotas empilhadas', async () => {
    await render(<RootLayout />);

    expect(mockStackScreenOptions).toHaveBeenCalledWith(
      expect.objectContaining({ headerBackButtonDisplayMode: 'minimal' })
    );
  });
});
