jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// ============================================================================================
// Conversão do `SharePickerSheet` (prop `visible`) para a rota nativa `formSheet`
// `/pet-share-format` (#508 — mesma razão do `/share-format`/`/another-cartoon`/`/consent`).
//
// Esta rota escolhe só o FORMATO (stories/feed): o template já chegou decidido via
// `useLocalSearchParams`. A escolha completa (template + formato) é gravada em
// `useSheetReturnStore.petShareChoice` antes do `router.back()` — quem executa o
// captureRef/share é a ORIGEM (`PetShareScreen`, ver `../index.test.tsx`), porque é ela quem
// segura os refs dos `PetShareCard` pré-renderizados.
// ============================================================================================

const mockRouterBack = jest.fn();
const mockSearchParams: { template?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
  useLocalSearchParams: () => mockSearchParams,
}));

// #574: inset de baixo NÃO-TRIVIAL (não 0, e diferente do `pb-8` do shell) — é o que permite provar
// que o conteúdo soma o inset em vez de medir a distância até a borda do sheet.
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { PetShareFormatScreen } from './PetShareFormatScreen';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

describe('PetShareFormatScreen (sheet nativo formSheet, conversão do SharePickerSheet)', () => {
  beforeEach(() => {
    mockRouterBack.mockClear();
    mockSearchParams.template = 'identity';
    useSheetReturnStore.setState({ petShareChoice: null });
  });

  it('renderiza o painel com os dois formatos e o cancelar', async () => {
    const { getByTestId } = await render(<PetShareFormatScreen />);

    expect(getByTestId('pet-share-format-panel')).toBeTruthy();
    expect(getByTestId('pet-share-format-stories')).toBeTruthy();
    expect(getByTestId('pet-share-format-feed')).toBeTruthy();
    expect(getByTestId('pet-share-format-cancel')).toBeTruthy();
  });

  it('escolher stories grava o template recebido por param + o formato, e fecha', async () => {
    mockSearchParams.template = 'identity';
    const { getByTestId } = await render(<PetShareFormatScreen />);

    await press(getByTestId('pet-share-format-stories'));

    expect(useSheetReturnStore.getState().petShareChoice).toEqual({
      template: 'identity',
      format: 'stories',
    });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  it('escolher feed com template=birthday grava os DOIS certos — não confunde com identity', async () => {
    mockSearchParams.template = 'birthday';
    const { getByTestId } = await render(<PetShareFormatScreen />);

    await press(getByTestId('pet-share-format-feed'));

    expect(useSheetReturnStore.getState().petShareChoice).toEqual({
      template: 'birthday',
      format: 'feed',
    });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  it('template ausente ou inválido no param cai em identity (fallback seguro)', async () => {
    mockSearchParams.template = undefined;
    const { getByTestId } = await render(<PetShareFormatScreen />);

    await press(getByTestId('pet-share-format-stories'));

    expect(useSheetReturnStore.getState().petShareChoice).toEqual({
      template: 'identity',
      format: 'stories',
    });
  });

  // #574 pela porta do PetShare: o `p-5` media até a BORDA do sheet, não até a área segura, e no
  // device "Cancelar" nascia sob o home indicator. Aritmética contra o inset MOCKADO (34) — um
  // `p-5` de volta dá 20 e reprova.
  it('afasta as ações do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<PetShareFormatScreen />);

    const style = StyleSheet.flatten(
      getByTestId('pet-share-format-panel').props.style
    ) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('cancelar fecha a rota SEM gravar escolha nenhuma', async () => {
    const { getByTestId } = await render(<PetShareFormatScreen />);

    await press(getByTestId('pet-share-format-cancel'));

    expect(useSheetReturnStore.getState().petShareChoice).toBeNull();
    expect(mockRouterBack).toHaveBeenCalled();
  });
});
