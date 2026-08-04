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

  // `padroes-de-tela.md` §7: vermelho como SINAL, nunca como TEXTO. `destructive` mede 3,4:1
  // sobre papel e reprovaria o AA de 4,5:1 — então ele entra pela borda (e pelo ícone), e a
  // mensagem fica `foreground` sobre `muted`. As duas pontas: o vermelho existe, e não está no
  // texto. A borda importa mais que o ícone porque `SFSymbol` é iOS-only: num Android o ícone
  // some e o sinal precisa sobreviver.
  it('o tom error põe o vermelho na borda, nunca no texto (AA)', async () => {
    const { getByTestId } = await render(
      <Banner testID="banner" tone="error" message="Falhou aqui." />,
    );

    const container = classNameOf(getByTestId('banner'));

    expect(container).toContain('border-destructive');
    expect(container).toContain('bg-muted');
    // Positivo antes do negativo: um `className` ausente faria o `not.toContain` passar sozinho.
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

  // #470: `border-border` mede 1,23:1 sobre o papel, abaixo do piso 3:1 do WCAG 1.4.11. O tom
  // `info` herda a superfície branca do `DrPetErrorBanner`, que já tinha essa correção — se ela
  // se perdesse na generalização, o banner mais comum do app voltaria a não ter perímetro.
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
