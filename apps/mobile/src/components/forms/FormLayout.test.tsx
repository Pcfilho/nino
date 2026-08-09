jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { fireEvent, render, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import '@/i18n';

import { FormLayout } from './FormLayout';
import type { FormScreenIds } from './ids';

const IDS: FormScreenIds = {
  screen: 'fake-screen',
  scroll: 'fake-scroll',
  loading: 'fake-loading',
  notFound: 'fake-not-found',
  form: 'fake-form',
  error: 'fake-error',
  save: 'fake-save',
};

describe('FormLayout', () => {
  it('o conteúdo rola e a ação de salvar NÃO — o rodapé fica fora do ScrollView', async () => {
    const screen = await render(
      <FormLayout ids={IDS} onSave={jest.fn()}>
        <Text testID="campo">campo</Text>
      </FormLayout>
    );

    const scroll = within(screen.getByTestId('fake-scroll'));
    expect(scroll.getByTestId('fake-form')).toBeTruthy();
    expect(scroll.queryByTestId('fake-save')).toBeNull();
    expect(screen.getByTestId('fake-save')).toBeTruthy();
  });

  it('o rótulo de salvar vem do i18n, não do chamador', async () => {
    const screen = await render(
      <FormLayout ids={IDS} onSave={jest.fn()}>
        <Text>campo</Text>
      </FormLayout>
    );

    expect(within(screen.getByTestId('fake-save')).getByText('Salvar')).toBeTruthy();
  });

  it('salvar dispara a ação do chamador', async () => {
    const onSave = jest.fn();
    const screen = await render(
      <FormLayout ids={IDS} onSave={onSave}>
        <Text>campo</Text>
      </FormLayout>
    );

    await fireEvent.press(screen.getByTestId('fake-save'));

    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['saveDisabled', { saveDisabled: true }],
    ['saving', { saving: true }],
  ])('com %s, o toque não chega no chamador', async (_nome, props) => {
    const onSave = jest.fn();
    const screen = await render(
      <FormLayout ids={IDS} onSave={onSave} {...props}>
        <Text>campo</Text>
      </FormLayout>
    );

    await fireEvent.press(screen.getByTestId('fake-save'));

    expect(onSave).not.toHaveBeenCalled();
  });

  it('a falha ao salvar aparece como banner de sistema, e some quando não há falha', async () => {
    const screen = await render(
      <FormLayout ids={IDS} onSave={jest.fn()} systemError={null}>
        <Text>campo</Text>
      </FormLayout>
    );
    expect(screen.queryByTestId('fake-error')).toBeNull();

    await screen.rerender(
      <FormLayout ids={IDS} onSave={jest.fn()} systemError="Não salvei o registro.">
        <Text>campo</Text>
      </FormLayout>
    );

    const banner = screen.getByTestId('fake-error');
    expect(within(banner).getByText('Não salvei o registro.')).toBeTruthy();
    expect(banner.props.className).toContain('border-destructive');
    expect(within(screen.getByTestId('fake-form')).queryByTestId('fake-error')).toBeNull();
  });

  it('a segunda ação do rodapé (excluir) fica no rodapé, não no conteúdo', async () => {
    const screen = await render(
      <FormLayout ids={IDS} onSave={jest.fn()} footerExtra={<Text testID="excluir">Excluir</Text>}>
        <Text>campo</Text>
      </FormLayout>
    );

    expect(screen.getByTestId('excluir')).toBeTruthy();
    expect(within(screen.getByTestId('fake-scroll')).queryByTestId('excluir')).toBeNull();
  });
});
