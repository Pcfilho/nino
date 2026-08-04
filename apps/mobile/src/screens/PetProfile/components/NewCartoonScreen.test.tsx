jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// ============================================================================================
// #369 · #508 — "Fazer um cartoon novo" do Perfil, agora como ROTA `/new-cartoon`.
//
// Duas coisas são cerca aqui:
//
// 1. A pergunta "de quem" NÃO existe nesta porta (decisão do Maestro na #369): o `petId` já
//    viaja pela navegação de origem (`PetProfile/index.tsx`), então este componente pergunta só
//    o MOTIVO, reusando `CartoonReasonStep` — o mesmo do sheet `/another-cartoon` (#347).
// 2. Como rota (não mais componente `visible`), a tela não recebe callback: o motivo escolhido
//    fica em `useSheetReturnStore.newCartoonAction` até `router.back()` — quem navega para
//    `/capture` é o Perfil, no próprio foco (ver `PetProfile/index.test.tsx`).
// ============================================================================================

const mockRouterBack = jest.fn();
let mockParams: { petName?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
  useLocalSearchParams: () => mockParams,
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

// #574: inset de baixo NÃO-TRIVIAL (não 0, e diferente do `pb-8` do shell) — é o que permite provar
// que o conteúdo soma o inset em vez de medir a distância até a borda do sheet.
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { RATING_TAGS } from '@nino/shared';

import '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { NewCartoonScreen } from './NewCartoonScreen';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

describe('NewCartoonScreen — só o MOTIVO, sem "de quem" (#369/#508)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterBack.mockClear();
    mockParams = { petName: 'Thor' };
    useSheetReturnStore.setState({ newCartoonAction: null });
  });

  it('CERCA: ao montar, pergunta só o motivo — nenhuma pergunta de "de quem" existe na tela', async () => {
    const { getByTestId, queryByTestId } = await render(<NewCartoonScreen />);

    expect(getByTestId('new-cartoon-reason')).toBeTruthy();
    expect(queryByTestId('another-cartoon-subject')).toBeNull();
    expect(queryByTestId('new-cartoon-subject')).toBeNull();
    expect(mockTrack).toHaveBeenCalledWith('new_cartoon_opened', { source: 'pet_profile' });
  });

  it('reusa as RATING_TAGS do #347, não uma lista própria', async () => {
    const { getByTestId } = await render(<NewCartoonScreen />);

    for (const tag of RATING_TAGS) {
      expect(getByTestId(`new-cartoon-tag-${tag}`)).toBeTruthy();
    }
  });

  it('ancora a pergunta no nome do pet recebido por param', async () => {
    const { getByText } = await render(<NewCartoonScreen />);

    expect(getByText(/Thor/)).toBeTruthy();
  });

  it('confirma com tags: grava o motivo no useSheetReturnStore e fecha a rota', async () => {
    const { getByTestId } = await render(<NewCartoonScreen />);

    await press(getByTestId('new-cartoon-tag-cor-errada'));
    await press(getByTestId('new-cartoon-continue'));

    expect(mockTrack).toHaveBeenCalledWith('new_cartoon_reason', {
      tags: ['cor-errada'],
      skipped: false,
    });
    expect(useSheetReturnStore.getState().newCartoonAction).toEqual({ tags: ['cor-errada'] });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  // #574 pela porta do Perfil: o `pt-4` sem par embaixo deixava a tela terminar no `pb-6` do
  // `CartoonReasonStep` (24), e o "Continuar" nascia sob o home indicator. Aritmética contra o
  // inset MOCKADO (34), não número escrito à mão.
  it('afasta o CTA do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<NewCartoonScreen />);

    const style = StyleSheet.flatten(getByTestId('new-cartoon-screen').props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('o motivo é opcional: seguir sem tag nenhuma é registrado como pulo, não como silêncio', async () => {
    const { getByTestId } = await render(<NewCartoonScreen />);

    await press(getByTestId('new-cartoon-continue'));

    expect(mockTrack).toHaveBeenCalledWith('new_cartoon_reason', { tags: [], skipped: true });
    expect(useSheetReturnStore.getState().newCartoonAction).toEqual({ tags: [] });
    expect(mockRouterBack).toHaveBeenCalled();
  });
});
