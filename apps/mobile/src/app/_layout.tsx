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

// Segura o splash até as fontes Aconchego Morno (#223) carregarem — sem isso a 1ª tela pisca
// na fonte de sistema antes de trocar pra Quicksand/Nunito Sans.
void SplashScreen.preventAutoHideAsync();

// A receita de sheet nativo, num lugar só (docs/design/native-ios-liquid-glass.md §formSheet).
// Ela mora AQUI e não dentro da tela porque `presentation` decide como a tela NASCE no navegador
// nativo: declarada de dentro, chega depois do nascimento e a rota vira card de tela cheia, com
// metade do conteúdo fora do alcance do toque (#508, medido no device). Cerca:
// `scripts/check-sheet-presentation.js`.
//
// `fitToContents` faz parte da receita PADRÃO, não é escolha por rota: a regra de altura está em
// `docs/design/navegacao.md` §4.2.1 — a exceção precisa nomear qual das duas forças (rolagem ou
// teclado) impede o sistema de medir o conteúdo, e só então troca para `TALL_SHEET_DETENTS`.
const SHEET_SCREEN_OPTIONS = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
  headerTransparent: true,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

// A ÚNICA altura explícita do app (`navegacao.md` §4.2.1). Uma constante e não quatro literais
// iguais: a exceção diz QUE precisa de altura fixa, e não abre de novo a pergunta de QUAL — foi
// dessa segunda pergunta, respondida por PR, que nasceram as três alturas que a §5.4 media.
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
            {/* #227: "daily-digest" saiu daqui — virou a raiz da tab "Hoje" em `(tabs)/`, não
                mais um formSheet do Stack raiz. #373: "medical-history" (formSheet) e
                "nino-evolution" (headerShown) também saem — a lei dos 4 baldes
                (docs/design/navegacao.md) reclassifica as duas como push dentro do stack da tab
                dona (Saúde e Hoje, respectivamente); o raiz não hospeda mais telas de conteúdo,
                só o funil (headerShown:false vale pra tudo que sobra aqui). */}
            <Stack screenOptions={{ headerShown: false, headerBackButtonDisplayMode: 'minimal' }}>
              {/* #508: `presentation` decide como a tela NASCE no navegador nativo, então declará-la
                  de dentro do componente de tela não pega — a rota vira card de tela cheia e metade
                  do conteúdo fica fora do alcance do toque. Medido no device; cerca em
                  `scripts/check-sheet-presentation.js`. */}
              <Stack.Screen name="share-format" options={SHEET_SCREEN_OPTIONS} />
              {/* EXCEÇÃO 1 do §4.2.1 — o conteúdo ROLA. #508, medido no device: o conteúdo destas
                  duas é o `CartoonReasonStep`, que é um `ScrollView`, e `ScrollView` não tem altura
                  intrínseca — com `fitToContents` o sheet nasce sem saber medir e o CTA "Continuar"
                  fica fora do alcance. Detente explícita devolve ao ScrollView um pai com altura.
                  Limitar o ScrollView por `maxHeight` NÃO resolve: testado no device, o sheet
                  continua sem medir. */}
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
              {/* #573: segue a receita padrão inteira (`fitToContents`) porque o conteúdo é uma
                  lista fixa de três linhas + disclaimer — sem `ScrollView`, o caso que forçou
                  detente explícita em `another-cartoon`/`new-cartoon`. */}
              <Stack.Screen name="size-reference" options={SHEET_SCREEN_OPTIONS} />
              {/* #574: estas três moraram dentro do componente de rota até aqui — mesmo defeito do
                  #508, só que sem cerca cobrindo `src/app/` para pegá-lo.
                  `permission-warmup` voltou para a receita padrão: pela regra do §4.2.1 ele não
                  puxa nenhuma das duas exceções (título + balão + dois botões, sem rolagem e sem
                  teclado), e o `[0.5]` que tinha era altura escolhida por PR — ela obrigava o
                  conteúdo a caber num quadro fixo em vez do contrário, e foi contra esse orçamento
                  que a #589 teve de dimensionar o mascote. */}
              <Stack.Screen name="permission-warmup" options={SHEET_SCREEN_OPTIONS} />
              {/* EXCEÇÃO 2 do §4.2.1 — o conteúdo recebe o TECLADO. `navegacao.md` §3 já registrava
                  que a detente briga com o teclado e que estas duas só cabem altas por isso. A
                  detente é metade do conserto: o teclado come o fundo do sheet mesmo a 0.75, então
                  o CTA só continua alcançável porque o conteúdo rola por baixo dele
                  (`automaticallyAdjustKeyboardInsets` nos dois sheets). */}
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
