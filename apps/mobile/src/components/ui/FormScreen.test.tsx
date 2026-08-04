import { render, within } from '@testing-library/react-native';

import { Text } from './Text';

import { FormScreen } from './FormScreen';

// #404 (regra 4 do formulário canônico): "salvar" tem que continuar alcançável com o teclado
// aberto — nas 6 telas ele rolava junto com o resto do formulário. A prova aqui não é "o botão
// existe" (isso sobrevive a um `<Button>` dentro do `ScrollView`); é que ele fica FORA da área
// rolável. Mova o `footer` de volta pra dentro do `<ScrollView>` (regressão plausível: alguém
// "simplificando" o wrapper) e o segundo teste fica vermelho.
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
