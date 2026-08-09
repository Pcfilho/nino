import { fireEvent, render } from '@testing-library/react-native';

import { Banner, type BannerTone } from './Banner';

const TONES: BannerTone[] = ['info', 'attention', 'error', 'success'];

function classNameOf(element: { props: { className?: string } }): string {
  return element.props.className ?? '';
}

describe('Banner', () => {
  it.each(TONES)('renderiza a mensagem e o testID no tom %s', async (tone) => {
    const { getByTestId, getByText } = await render(
      <Banner testID="banner" tone={tone} message="O Dr. Pet está descansando agora." />,
    );

    expect(getByTestId('banner')).toBeTruthy();
    expect(getByText('O Dr. Pet está descansando agora.')).toBeTruthy();
  });

  it('renderiza o título só quando recebe um', async () => {
    const { queryByTestId, rerender } = await render(
      <Banner testID="banner" tone="info" message="corpo" />,
    );
    expect(queryByTestId('banner-title')).toBeNull();

    await rerender(<Banner testID="banner" tone="info" message="corpo" title="Aviso" />);
    expect(queryByTestId('banner-title')).toBeTruthy();
  });

  it('dispara a ação quando ela existe, e não renderiza alvo nenhum quando não existe', async () => {
    const onPress = jest.fn();
    const { getByTestId, queryByTestId, rerender } = await render(
      <Banner testID="banner" tone="error" message="corpo" />,
    );
    expect(queryByTestId('banner-action')).toBeNull();

    await rerender(
      <Banner
        testID="banner"
        tone="error"
        message="corpo"
        action={{ label: 'Tentar de novo', onPress }}
      />,
    );
    await fireEvent.press(getByTestId('banner-action'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('o tom error põe o vermelho na borda, nunca no texto (AA)', async () => {
    const { getByTestId } = await render(
      <Banner testID="banner" tone="error" message="Falhou aqui." />,
    );

    const container = classNameOf(getByTestId('banner'));

    expect(container).toContain('border-destructive');
    expect(container).toContain('bg-muted');
    expect(classNameOf(getByTestId('banner-message'))).toContain('text-foreground');
    expect(classNameOf(getByTestId('banner-message'))).not.toContain('destructive');
  });

  it('a borda existe em todos os tons — trocar de tom não pode mudar a altura do banner', async () => {
    for (const tone of TONES) {
      const { getByTestId, unmount } = await render(
        <Banner testID="banner" tone={tone} message="corpo" />,
      );

      expect(classNameOf(getByTestId('banner'))).toMatch(/\bborder\b/);
      await unmount();
    }
  });

  it('o tom info preserva o hairline ink-mute do DrPetErrorBanner (#470)', async () => {
    const { getByTestId } = await render(<Banner testID="banner" tone="info" message="corpo" />);

    const container = classNameOf(getByTestId('banner'));

    expect(container).toContain('border-ink-mute');
    expect(container).not.toContain('border-border');
  });

  it('não inventa copy: mensagem, título e rótulo da ação vêm do chamador', async () => {
    const { getByText } = await render(
      <Banner
        testID="banner"
        tone="attention"
        title="A dose do Thor está esperando"
        message="Confirme quando ele tomar."
        action={{ label: 'Confirmar', onPress: jest.fn() }}
      />,
    );

    expect(getByText('A dose do Thor está esperando')).toBeTruthy();
    expect(getByText('Confirme quando ele tomar.')).toBeTruthy();
    expect(getByText('Confirmar')).toBeTruthy();
  });
});
