import { fireEvent, render } from '@testing-library/react-native';

import { ListItem } from './ListItem';
import { Text } from './Text';

describe('ListItem', () => {
  it('renderiza título e subtítulo', async () => {
    const { getByText } = await render(
      <ListItem testID="row" title="Carteira de vacinação" subtitle="4 vacinas · em dia" />,
    );

    expect(getByText('Carteira de vacinação')).toBeTruthy();
    expect(getByText('4 vacinas · em dia')).toBeTruthy();
  });

  it('dispara onPress quando a linha inteira é tocada', async () => {
    const onPress = jest.fn();
    const { getByTestId } = await render(
      <ListItem testID="row" title="Medicações" onPress={onPress} />,
    );

    await fireEvent.press(getByTestId('row'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  // `hierarquia-de-botoes.md` §3: linha de lista com chevron NÃO é botão — a linha inteira é o
  // alvo. A prova é que o papel de botão mora na própria linha, não num filho dela.
  it('a linha inteira é o alvo — o papel de botão está nela, não num filho', async () => {
    const { getByTestId } = await render(
      <ListItem testID="row" title="Peso" onPress={jest.fn()} />,
    );

    expect(getByTestId('row').props.accessibilityRole).toBe('button');
  });

  it('mostra chevron por padrão quando é pressionável', async () => {
    const { queryByTestId } = await render(
      <ListItem testID="row" title="Peso" onPress={jest.fn()} />,
    );

    expect(queryByTestId('row-chevron')).toBeTruthy();
  });

  it('não mostra chevron nem promete toque quando não é pressionável', async () => {
    const { getByTestId, queryByTestId } = await render(<ListItem testID="row" title="Peso" />);

    expect(queryByTestId('row-chevron')).toBeNull();
    expect(getByTestId('row').props.accessibilityRole).toBeUndefined();
  });

  it('permite desligar o chevron mesmo sendo pressionável', async () => {
    const { queryByTestId } = await render(
      <ListItem testID="row" title="Peso" onPress={jest.fn()} chevron={false} />,
    );

    expect(queryByTestId('row-chevron')).toBeNull();
  });

  it('renderiza o slot de status recebido (é onde o StatusChip entra)', async () => {
    const { getByTestId } = await render(
      <ListItem testID="row" title="Vacinas" status={<Text testID="row-status">em dia</Text>} />,
    );

    expect(getByTestId('row-status')).toBeTruthy();
  });

  it('não renderiza subtítulo quando não recebe um', async () => {
    const { queryByTestId } = await render(<ListItem testID="row" title="Vacinas" />);

    expect(queryByTestId('row-subtitle')).toBeNull();
  });

  it('destructive tinge o rótulo; sem ele o rótulo fica grafite', async () => {
    const { getByText, rerender } = await render(
      <ListItem testID="row" title="Apagar registro" />,
    );
    // Positivo antes do negativo: um `className` ausente faria o `not.toContain` passar sozinho.
    expect(getByText('Apagar registro').props.className).toContain('text-foreground');
    expect(getByText('Apagar registro').props.className).not.toContain('destructive');

    await rerender(<ListItem testID="row" title="Apagar registro" destructive />);
    expect(getByText('Apagar registro').props.className).toContain('text-destructive');
  });
});
