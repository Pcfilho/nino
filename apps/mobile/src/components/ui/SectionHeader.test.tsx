import { fireEvent, render } from '@testing-library/react-native';

import { SectionHeader } from './SectionHeader';

describe('SectionHeader — o cabeçalho de seção (§4)', () => {
  it('mostra o título com a grafia única de heading — não uma das cinco que o §1 mediu', async () => {
    const screen = await render(<SectionHeader testID="secao" title="Vacinas" />);

    const titulo = screen.getByText('Vacinas');
    expect(titulo.props.className).toContain('text-xl');
    expect(titulo.props.className).toContain('font-semibold');
  });

  it('sem `action`, não renderiza botão nenhum', async () => {
    const screen = await render(<SectionHeader testID="secao" title="Vacinas" />);

    expect(screen.queryByTestId('secao-action')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a ação é tocável e chama o `onPress` recebido', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <SectionHeader testID="secao" title="Vacinas" action={{ label: 'Ver todas', onPress }} />
    );

    const acao = screen.getByTestId('secao-action');
    expect(acao.props.accessibilityRole).toBe('button');
    fireEvent.press(acao);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  // Nota N1 do §5 (`hierarquia-de-botoes.md`): a saída em texto laranja vira um SEGUNDO CTA laranja
  // competindo com o botão principal da tela. O rótulo da ação é papel `label`, e a cor dele é a do
  // texto — nunca `text-primary`.
  it('o rótulo da ação usa o papel `label` e não vira um segundo CTA laranja', async () => {
    const screen = await render(
      <SectionHeader testID="secao" title="Vacinas" action={{ label: 'Ver todas', onPress: jest.fn() }} />
    );

    const rotulo = screen.getByText('Ver todas');
    expect(rotulo.props.className).toContain('text-sm');
    expect(rotulo.props.className).toContain('font-medium');
    expect(rotulo.props.className).not.toContain('text-primary');
  });
});
