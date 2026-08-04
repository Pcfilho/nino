jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// ============================================================================================
// #347 · spec-06 §9.6/§11.6 — a CERCA de ordem do sheet "Fazer outro", agora como ROTA (#508).
//
// A pergunta "de quem" tem que vir ANTES da pergunta "por quê", e a UI de motivo tem que estar
// AUSENTE até o ramo "do mesmo pet" ser escolhido — ausente por completo no ramo "de outro pet"
// (decisão recusada §11.6: abrir com "não gostou?" planta insatisfação que não existia).
//
// Como rota (não mais componente `visible`), a tela não recebe callback: a escolha é gravada em
// `useSheetReturnStore.anotherCartoonAction` antes do `router.back()` — quem navega pra captura é
// a casa anônima, no próprio foco (ver `AnonHome/index.test.tsx`).
// ============================================================================================

const mockRouterBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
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

import { AnotherCartoonScreen } from './AnotherCartoonScreen';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

describe('AnotherCartoonScreen — DE QUEM antes de POR QUÊ (§9.6 / §11.6)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterBack.mockClear();
    useSheetReturnStore.setState({ anotherCartoonAction: null });
  });

  it('CERCA: ao montar, pergunta de quem e NENHUMA pergunta de motivo existe na tela', async () => {
    const { getByTestId, queryByTestId } = await render(<AnotherCartoonScreen />);

    expect(getByTestId('another-cartoon-subject')).toBeTruthy();
    expect(getByTestId('another-cartoon-same-pet')).toBeTruthy();
    expect(getByTestId('another-cartoon-other-pet')).toBeTruthy();
    expect(queryByTestId('another-cartoon-reason')).toBeNull();
    expect(queryByTestId('another-cartoon-tags')).toBeNull();
    RATING_TAGS.forEach((tag) => {
      expect(queryByTestId(`another-cartoon-tag-${tag}`)).toBeNull();
    });
    expect(mockTrack).toHaveBeenCalledWith('another_cartoon_opened');
  });

  it('CERCA: "de outro pet" fecha a rota SEM nunca perguntar o motivo', async () => {
    const { getByTestId, queryByTestId } = await render(<AnotherCartoonScreen />);

    await press(getByTestId('another-cartoon-other-pet'));

    expect(queryByTestId('another-cartoon-reason')).toBeNull();
    RATING_TAGS.forEach((tag) => {
      expect(queryByTestId(`another-cartoon-tag-${tag}`)).toBeNull();
    });
    expect(mockTrack).not.toHaveBeenCalledWith('another_cartoon_reason', expect.anything());
    expect(useSheetReturnStore.getState().anotherCartoonAction).toEqual({
      subject: 'other_pet',
      tags: [],
    });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  it('"de outro pet" emite o sinal de múltiplos pets (ADR 0003)', async () => {
    const { getByTestId } = await render(<AnotherCartoonScreen />);

    await press(getByTestId('another-cartoon-other-pet'));

    expect(mockTrack).toHaveBeenCalledWith('another_cartoon_subject', { subject: 'other_pet' });
    expect(mockTrack).toHaveBeenCalledWith('multi_pet_signal', { source: 'another_cartoon' });
  });

  it('"do mesmo pet" é o ÚNICO ramo que pergunta o motivo, e reusa as RATING_TAGS', async () => {
    const { getByTestId } = await render(<AnotherCartoonScreen />);

    await press(getByTestId('another-cartoon-same-pet'));

    expect(getByTestId('another-cartoon-reason')).toBeTruthy();
    RATING_TAGS.forEach((tag) => {
      expect(getByTestId(`another-cartoon-tag-${tag}`)).toBeTruthy();
    });
    expect(mockTrack).toHaveBeenCalledWith('another_cartoon_subject', { subject: 'same_pet' });
    expect(mockTrack).not.toHaveBeenCalledWith('multi_pet_signal', expect.anything());
    // Ainda não confirmou o motivo: a rota não fechou.
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('o motivo é opcional: fecha a rota com as tags escolhidas, sem exigir nenhuma', async () => {
    const { getByTestId } = await render(<AnotherCartoonScreen />);

    await press(getByTestId('another-cartoon-same-pet'));
    await press(getByTestId('another-cartoon-tag-cor-errada'));
    await press(getByTestId('another-cartoon-continue'));

    expect(mockTrack).toHaveBeenCalledWith('another_cartoon_reason', {
      tags: ['cor-errada'],
      skipped: false,
    });
    expect(useSheetReturnStore.getState().anotherCartoonAction).toEqual({
      subject: 'same_pet',
      tags: ['cor-errada'],
    });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  // #574 pela porta do "fazer outro". Os DOIS passos são cercados porque cada um tem o próprio
  // rodapé: o `pb-8` do passo de quem media até a BORDA do sheet, e o passo do motivo terminava no
  // `pb-6` do `CartoonReasonStep` — nos dois casos a última ação nascia sob o home indicator.
  // Aritmética contra o inset MOCKADO (34): um `pb-8` de volta dá 32 e reprova.
  it.each([
    ['de quem', 'another-cartoon-subject', false],
    ['do motivo', 'another-cartoon-reason-sheet', true],
  ])('no passo %s, afasta as ações do home indicator somando o inset', async (_passo, testID, precisaAvancar) => {
    const { getByTestId } = await render(<AnotherCartoonScreen />);
    if (precisaAvancar) await press(getByTestId('another-cartoon-same-pet'));

    const style = StyleSheet.flatten(getByTestId(testID as string).props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('seguir sem tag nenhuma é registrado como pulo, não como silêncio', async () => {
    const { getByTestId } = await render(<AnotherCartoonScreen />);

    await press(getByTestId('another-cartoon-same-pet'));
    await press(getByTestId('another-cartoon-continue'));

    expect(mockTrack).toHaveBeenCalledWith('another_cartoon_reason', { tags: [], skipped: true });
    expect(mockRouterBack).toHaveBeenCalled();
  });
});
