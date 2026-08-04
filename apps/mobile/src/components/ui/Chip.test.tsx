import { fireEvent, render } from '@testing-library/react-native';

import { Chip } from './Chip';

function classNameOf(element: { props: { className?: string } }): string {
  return element.props.className ?? '';
}

describe('Chip', () => {
  it('renderiza o rótulo', async () => {
    const { getByText } = await render(<Chip testID="chip" label="Brincalhão" />);

    expect(getByText('Brincalhão')).toBeTruthy();
  });

  it('dispara onPress ao ser tocado', async () => {
    const onPress = jest.fn();
    const { getByTestId } = await render(
      <Chip testID="chip" label="Brincalhão" onPress={onPress} />,
    );

    await fireEvent.press(getByTestId('chip'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('anuncia o estado de seleção para o leitor de tela', async () => {
    const { getByTestId } = await render(
      <Chip testID="chip" label="Brincalhão" selected onPress={jest.fn()} />,
    );

    expect(getByTestId('chip').props.accessibilityState).toMatchObject({ selected: true });
  });

  // CRITÉRIO DE ACEITE 7 de `hierarquia-de-botoes.md`: chip selecionado não usa `primary` —
  // nem sólido nem tint (`/10`). Um chip laranja disputa a atenção com o único CTA da tela, e
  // foi por não haver este componente que "um CTA laranja por tela" deixou de ser contável.
  // A asserção olha o className do contêiner E o do rótulo: pintar o texto de laranja seria a
  // mesma disputa por outro caminho.
  it('selecionado usa accent/borda e NUNCA bg-primary (critério de aceite 7)', async () => {
    const { getByTestId, getByText } = await render(
      <Chip testID="chip" label="Brincalhão" selected onPress={jest.fn()} />,
    );

    const container = classNameOf(getByTestId('chip'));
    const label = classNameOf(getByText('Brincalhão'));

    expect(container).toContain('bg-accent');
    expect(container).toContain('border-accent');
    expect(container).not.toContain('bg-primary');
    expect(container).not.toMatch(/bg-primary\/\d+/);
    // O positivo antes do negativo: sem ele, um `className` ausente faria o `not.toContain`
    // passar sozinho e a cerca mediria nada.
    expect(label).toContain('text-accent-foreground');
    expect(label).not.toContain('text-primary');
  });

  it('não selecionado também fica longe do primary', async () => {
    const { getByTestId } = await render(
      <Chip testID="chip" label="Brincalhão" onPress={jest.fn()} />,
    );

    const container = classNameOf(getByTestId('chip'));

    expect(container).toContain('bg-muted');
    expect(container).not.toContain('primary');
  });

  it('sem onPress vira etiqueta estática, sem papel de botão', async () => {
    const { getByTestId } = await render(<Chip testID="chip" label="Filhote" />);

    expect(getByTestId('chip').props.accessibilityRole).toBeUndefined();
  });

  it('cresce o alvo de toque por hitSlop, sem engordar a pílula', async () => {
    const { getByTestId } = await render(
      <Chip testID="chip" label="Brincalhão" onPress={jest.fn()} />,
    );

    expect(getByTestId('chip').props.hitSlop).toBeGreaterThan(0);
  });
});
