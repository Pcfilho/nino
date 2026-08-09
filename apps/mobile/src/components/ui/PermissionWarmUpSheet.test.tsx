import { render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import i18n from '@/i18n';

const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { PermissionWarmUpSheet } from './PermissionWarmUpSheet';

function renderSheet() {
  return render(
    <PermissionWarmUpSheet
      testID="permission-warmup-camera"
      title="Título"
      body="Corpo"
      continueLabel="Continuar"
      postponeLabel="Agora não"
      onContinue={jest.fn()}
      onPostpone={jest.fn()}
    />,
  );
}

describe('PermissionWarmUpSheet (#574 — enquadramento no device)', () => {
  it('soma o inset de baixo ao respiro do rodapé, em vez de medir até a borda do sheet', async () => {
    const { getByTestId } = await renderSheet();

    const style = StyleSheet.flatten(getByTestId('permission-warmup-camera').props.style);
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('NÃO empurra o conteúdo pelo inset de topo — quem resolve o topo é o sheet nativo', async () => {
    const { getByTestId } = await renderSheet();

    const style = StyleSheet.flatten(getByTestId('permission-warmup-camera').props.style) ?? {};
    expect(Number(style.paddingTop ?? 0)).toBeLessThan(INSETS.top);
  });

  it.each([
    ['camera', 'permissionWarmUp.camera.body'],
    ['notifications', 'permissionWarmUp.notifications.body'],
  ])('põe a fala do warm-up de %s no balão do NinoGuide (#314)', async (kind, chave) => {
    const fala = i18n.t(chave);
    expect(fala.length).toBeGreaterThan(40);
    expect(fala).not.toBe(chave);

    const { getByTestId } = await render(
      <PermissionWarmUpSheet
        testID={`permission-warmup-${kind}`}
        title={i18n.t(`permissionWarmUp.${kind}.title`)}
        body={fala}
        continueLabel="Continuar"
        postponeLabel="Agora não"
        onContinue={jest.fn()}
        onPostpone={jest.fn()}
      />,
    );

    const bubble = getByTestId('nino-guide-bubble');
    expect(within(bubble).getByText(fala)).toBeTruthy();
    expect(bubble.props.accessibilityLabel).toBe(fala);
  });
});
