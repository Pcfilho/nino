import { render, within } from '@testing-library/react-native';

import { Text } from './Text';

import { FormScreen } from './FormScreen';

describe('FormScreen (#404, regra 4/5: rodapé fixo + teclado)', () => {
  it('renderiza o conteúdo rolável e o rodapé', async () => {
    const screen = await render(
      <FormScreen scrollTestID="form-scroll" footer={<Text testID="form-footer">Salvar</Text>}>
        <Text testID="form-body">campo</Text>
      </FormScreen>
    );

    expect(screen.getByTestId('form-body')).toBeTruthy();
    expect(screen.getByTestId('form-footer')).toBeTruthy();
  });

  it('o rodapé NÃO está dentro do ScrollView — não rola com o conteúdo', async () => {
    const screen = await render(
      <FormScreen scrollTestID="form-scroll" footer={<Text testID="form-footer">Salvar</Text>}>
        <Text testID="form-body">campo</Text>
      </FormScreen>
    );

    const scroll = within(screen.getByTestId('form-scroll'));
    expect(scroll.getByTestId('form-body')).toBeTruthy();
    expect(scroll.queryByTestId('form-footer')).toBeNull();
  });

  it('sem footer, não renderiza a faixa de rodapé', async () => {
    const screen = await render(
      <FormScreen scrollTestID="form-scroll">
        <Text testID="form-body">campo</Text>
      </FormScreen>
    );

    expect(screen.queryByTestId('form-footer')).toBeNull();
  });
});
