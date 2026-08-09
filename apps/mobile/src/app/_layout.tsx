import '../global.css';

import { NunitoSans_400Regular, NunitoSans_600SemiBold, NunitoSans_700Bold } from '@expo-google-fonts/nunito-sans';
import { Quicksand_600SemiBold, Quicksand_700Bold } from '@expo-google-fonts/quicksand';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ninoNavigationTheme } from '@/lib/navigationTheme';
import { AppProviders } from '@/providers/AppProviders';

export { ErrorBoundary } from '@/screens/ErrorBoundary';

void SplashScreen.preventAutoHideAsync();

const SHEET_SCREEN_OPTIONS = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
  headerTransparent: true,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

const TALL_SHEET_DETENTS: number[] = [0.75, 1];

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Quicksand_600SemiBold,
    Quicksand_700Bold,
    NunitoSans_400Regular,
    NunitoSans_600SemiBold,
    NunitoSans_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProviders>
          <StatusBar style="dark" />
          <ThemeProvider value={ninoNavigationTheme}>
            <Stack screenOptions={{ headerShown: false, headerBackButtonDisplayMode: 'minimal' }}>
              <Stack.Screen name="share-format" options={SHEET_SCREEN_OPTIONS} />
              <Stack.Screen
                name="another-cartoon"
                options={{ ...SHEET_SCREEN_OPTIONS, sheetAllowedDetents: TALL_SHEET_DETENTS }}
              />
              <Stack.Screen name="consent" options={SHEET_SCREEN_OPTIONS} />
              <Stack.Screen
                name="new-cartoon"
                options={{ ...SHEET_SCREEN_OPTIONS, sheetAllowedDetents: TALL_SHEET_DETENTS }}
              />
              <Stack.Screen name="pet-share-format" options={SHEET_SCREEN_OPTIONS} />
              <Stack.Screen name="size-reference" options={SHEET_SCREEN_OPTIONS} />
              <Stack.Screen name="permission-warmup" options={SHEET_SCREEN_OPTIONS} />
              <Stack.Screen
                name="sign-in"
                options={{ ...SHEET_SCREEN_OPTIONS, sheetAllowedDetents: TALL_SHEET_DETENTS }}
              />
              <Stack.Screen
                name="sign-up"
                options={{ ...SHEET_SCREEN_OPTIONS, sheetAllowedDetents: TALL_SHEET_DETENTS }}
              />
            </Stack>
          </ThemeProvider>
        </AppProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
