import { act, fireEvent, render } from '@testing-library/react-native';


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

  it('CERCA: ao escolher um formato, só grava {format, intent} no store e fecha — não captura nem compartilha', async () => {
    const { getByTestId } = await render(<ShareFormatScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('share-format-stories'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'stories', intent: 'share' });
    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockImpactAsync).toHaveBeenCalledWith('light');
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
