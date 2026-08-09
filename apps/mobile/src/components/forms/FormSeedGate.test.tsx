import { render, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import { FormSeedGate } from './FormSeedGate';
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

const mounted = jest.fn();
function Filho() {
  mounted();
  return <Text testID="filho">campos</Text>;
}

describe('FormSeedGate', () => {
  beforeEach(() => mounted.mockClear());

  it('sem semente e com busca em voo: espera, e o formulário NÃO monta', async () => {
    const screen = await render(
      <FormSeedGate ids={IDS} seeded={false} loading message="Não carreguei.">
        <Filho />
      </FormSeedGate>
    );

    expect(screen.getByTestId('fake-loading')).toBeTruthy();
    expect(screen.queryByTestId('filho')).toBeNull();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('sem semente e sem busca em voo: erro de sistema, e o formulário NÃO monta', async () => {
    const screen = await render(
      <FormSeedGate ids={IDS} seeded={false} loading={false} message="Não carreguei.">
        <Filho />
      </FormSeedGate>
    );

    const banner = screen.getByTestId('fake-not-found');
    expect(within(banner).getByText('Não carreguei.')).toBeTruthy();
    expect(screen.queryByTestId('fake-loading')).toBeNull();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('o erro de semente usa o vermelho de sistema na borda, nunca no texto', async () => {
    const screen = await render(
      <FormSeedGate ids={IDS} seeded={false} loading={false} message="Não carreguei.">
        <Filho />
      </FormSeedGate>
    );

    expect(screen.getByTestId('fake-not-found').props.className).toContain('border-destructive');
    expect(screen.getByTestId('fake-not-found-message').props.className).not.toContain(
      'destructive'
    );
  });

  it('com a semente em mãos, sai da frente: o formulário monta e o portão não desenha nada', async () => {
    const screen = await render(
      <FormSeedGate ids={IDS} seeded loading={false} message="Não carreguei.">
        <Filho />
      </FormSeedGate>
    );

    expect(mounted).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('filho')).toBeTruthy();
    expect(screen.queryByTestId('fake-screen')).toBeNull();
    expect(screen.queryByTestId('fake-loading')).toBeNull();
    expect(screen.queryByTestId('fake-not-found')).toBeNull();
  });

  it('os dois ramos de espera montam o mesmo shell da tela, e nenhum deles tem rodapé', async () => {
    for (const loading of [true, false]) {
      const screen = await render(
        <FormSeedGate ids={IDS} seeded={false} loading={loading} message="Não carreguei.">
          <Filho />
        </FormSeedGate>
      );

      expect(screen.getByTestId('fake-screen')).toBeTruthy();
      expect(screen.getByTestId('fake-scroll')).toBeTruthy();
      expect(screen.queryByTestId('fake-save')).toBeNull();
      await screen.unmount();
    }
  });
});
