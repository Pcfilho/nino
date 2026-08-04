import { act, fireEvent, render } from '@testing-library/react-native';

// ============================================================================================
// #508 — o sheet `/share-format` deixou de EXECUTAR captureRef/Sharing/MediaLibrary. Suspendendo
// o `router.back()`, a folha nativa de compartilhar aparecia completa; com `back()` antes OU
// depois do `shareAsync`, ela morria — a UIKit descarta uma apresentação feita durante o dismiss
// de outra. A execução mudou de casa para a ORIGEM (`SingleReveal`/`AnonHomeScreen`), coberta em
// `shareCorridorAnonimo.test.tsx` (reveal) e `AnonHome/index.test.tsx` (casa anônima). O que
// sobra AQUI é só o sheet: ele escolhe o FORMATO, embala com a INTENÇÃO que já chegou por param, e
// fecha — nada de captura, nada de rede, nada de UI de resultado.
// ============================================================================================

const mockRouterBack = jest.fn();
const mockSearchParams: { intent?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
  useLocalSearchParams: () => mockSearchParams,
  Stack: { Screen: () => null },
}));

const mockImpactAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-haptics', () => ({
  impactAsync: (...args: unknown[]) => mockImpactAsync(...args),
  ImpactFeedbackStyle: { Light: 'light' },
}));

// #574: inset de baixo NÃO-TRIVIAL (não 0, e diferente do `pb-8` do shell) — é o que permite provar
// que o conteúdo soma o inset em vez de medir a distância até a borda do sheet.
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';
import { ShareFormatScreen } from './ShareFormatScreen';

describe('ShareFormatScreen (#5/#157/#508 — sheet nativo formSheet, só devolve a escolha)', () => {
  beforeEach(() => {
    mockRouterBack.mockClear();
    mockImpactAsync.mockClear();
    mockSearchParams.intent = undefined;
    useSheetReturnStore.setState({ shareChoice: null });
  });

  it('renderiza o painel de escolha de formato', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    expect(getByTestId('share-format-panel')).toBeTruthy();
    expect(getByTestId('share-format-stories')).toBeTruthy();
    expect(getByTestId('share-format-feed')).toBeTruthy();
  });

  // CERCA (a): o sheet grava a escolha e fecha — nada de execução aqui dentro.
  it('CERCA: ao escolher um formato, só grava {format, intent} no store e fecha — não captura nem compartilha', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-stories'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'stories', intent: 'share' });
    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockImpactAsync).toHaveBeenCalledWith('light');
    // Nenhum motor de captura/compartilhamento foi sequer importado por este arquivo: se ele
    // tivesse voltado, `captureRef`/`Sharing`/`MediaLibrary` não estariam mockados aqui e o
    // teste estouraria por módulo real ausente (Firebase/nativo) em vez de passar silenciosamente.
  });

  it('escolher feed grava o formato feed', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-feed'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'feed', intent: 'share' });
  });

  it('a intenção (compartilhar/salvar) já decidida na origem viaja no param e volta junto da escolha', async () => {
    mockSearchParams.intent = 'save';
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-stories'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'stories', intent: 'save' });
  });

  it('sem intent no param, assume compartilhar', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-feed'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'feed', intent: 'share' });
  });

  it('o painel muda de título entre intent=save e intent=share (padrão)', async () => {
    mockSearchParams.intent = 'save';
    const saveScreen = await render(<ShareFormatScreen />);
    expect(saveScreen.getByText('Save in which format?')).toBeTruthy();

    mockSearchParams.intent = undefined;
    const shareScreen = await render(<ShareFormatScreen />);
    expect(shareScreen.getByText('Choose a format')).toBeTruthy();
  });

  // #574 pela porta do formato: o `p-5` que este painel tinha media a distância até a BORDA do
  // sheet, não até a área segura, e no device "Cancelar" nascia sob o home indicator. Aritmética
  // contra o inset MOCKADO (34), não número escrito à mão: um `p-5` de volta dá 20 e reprova.
  it('afasta as ações do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    const style = StyleSheet.flatten(getByTestId('share-format-panel').props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('volta ao tocar em cancelar, sem gravar escolha nenhuma', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-cancel'));
    });

    expect(mockRouterBack).toHaveBeenCalled();
    expect(useSheetReturnStore.getState().shareChoice).toBeNull();
  });
});
