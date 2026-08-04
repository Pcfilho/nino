import { fireEvent, render } from '@testing-library/react-native';

import { Button } from './Button';

// `button-classes.test.ts` cerca os MAPAS; esta cerca prova que eles chegam à árvore renderizada.
// A distinção não é acadêmica: um `Button` que esquecesse de repassar `size` deixaria as duas
// cercas de classe verdes e mesmo assim renderizaria todo `lg` com 48pt.
describe('Button', () => {
  it('renderiza o título recebido', async () => {
    const screen = await render(<Button testID="cta" title="Salvar" onPress={jest.fn()} />);

    expect(screen.getByText('Salvar')).toBeTruthy();
  });

  it('a variante e o tamanho chegam ao container, não só ao mapa de classes', async () => {
    const screen = await render(
      <Button testID="cta" title="Confirmar dose" variant="confirm" size="lg" onPress={jest.fn()} />
    );

    const { className } = screen.getByTestId('cta').props;
    expect(className).toContain('bg-confirm');
    expect(className).toContain('h-14');
    expect(className).toContain('w-full');
  });

  it('sem `size`, o botão nasce md (48pt) — o padrão de tudo', async () => {
    const screen = await render(<Button testID="cta" title="Salvar" onPress={jest.fn()} />);

    expect(screen.getByTestId('cta').props.className).toContain('h-12');
  });

  it('o gradiente é da variante primary-gradient, e só dela', async () => {
    const comGradiente = await render(
      <Button testID="cta" title="Ver" variant="primary-gradient" onPress={jest.fn()} />
    );
    const semGradiente = await render(
      <Button testID="cta-2" title="Ver" variant="primary" onPress={jest.fn()} />
    );

    expect(comGradiente.queryByTestId('button-gradient')).toBeTruthy();
    expect(semGradiente.queryByTestId('button-gradient')).toBeNull();
  });

  it('loading troca o rótulo pelo spinner e desabilita o toque', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <Button testID="cta" title="Salvar" loading onPress={onPress} />
    );

    expect(screen.queryByText('Salvar')).toBeNull();
    expect(screen.getByTestId('cta').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(screen.getByTestId('cta'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
