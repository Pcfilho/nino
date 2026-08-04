import { render } from '@testing-library/react-native';

import { colors } from '@/constants/tokens';

import { Loading } from './Loading';

describe('Loading', () => {
  it('encaminha o testID (as telas migram sem perder o getByTestId que já tinham)', async () => {
    const { getByTestId } = await render(<Loading testID="vaccination-wallet-loading" />);

    expect(getByTestId('vaccination-wallet-loading')).toBeTruthy();
    expect(getByTestId('vaccination-wallet-loading-indicator')).toBeTruthy();
  });

  // Metade das 20 chamadas cruas passa `color={colors.primary}` e a outra metade não — a mesma
  // espera muda de cor conforme a tela. A cerca compara com o TOKEN, não com um hex digitado:
  // um hex literal aqui passaria mesmo se o token mudasse.
  it('usa o token primary, e não a cor default do sistema', async () => {
    const { getByTestId } = await render(<Loading testID="loading" />);

    expect(getByTestId('loading-indicator').props.color).toBe(colors.primary);
  });

  it('renderiza o label quando recebe um, e nada quando não recebe', async () => {
    const { queryByTestId, getByText, rerender } = await render(<Loading testID="loading" />);
    expect(queryByTestId('loading-label')).toBeNull();

    await rerender(<Loading testID="loading" label="Buscando as vacinas do Thor" />);
    expect(getByText('Buscando as vacinas do Thor')).toBeTruthy();
  });

  it('aceita o tamanho large sem perder a cor', async () => {
    const { getByTestId } = await render(<Loading testID="loading" size="large" />);

    expect(getByTestId('loading-indicator').props.size).toBe('large');
    expect(getByTestId('loading-indicator').props.color).toBe(colors.primary);
  });
});
