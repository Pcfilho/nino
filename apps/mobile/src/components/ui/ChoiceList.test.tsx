import { fireEvent, render } from '@testing-library/react-native';

import { ChoiceList } from './ChoiceList';

describe('ChoiceList (primitivo de escolha por toque)', () => {
  const opcoes = [
    { id: 'upToDate', label: 'Em dia' },
    { id: 'notSure', label: 'Não sei', hint: 'A gente confere depois' },
  ] as const;

  it('devolve o id de domínio (camelCase) no onSelect, não o testID', async () => {
    const onSelect = jest.fn();
    const { getByTestId } = await render(
      <ChoiceList options={opcoes} onSelect={onSelect} testIDPrefix="vacina" />
    );

    fireEvent.press(getByTestId('vacina-up-to-date'));

    expect(onSelect).toHaveBeenCalledWith('upToDate');
  });

  it('testID sai em kebab-case a partir do id camelCase (regra do CLAUDE.md)', async () => {
    const { getByTestId } = await render(
      <ChoiceList options={opcoes} onSelect={jest.fn()} testIDPrefix="vacina" />
    );

    expect(getByTestId('vacina-up-to-date')).toBeTruthy();
    expect(getByTestId('vacina-not-sure')).toBeTruthy();
  });

  it('a opção escolhida se anuncia como selecionada — e só ela', async () => {
    const { getByTestId } = await render(
      <ChoiceList options={opcoes} onSelect={jest.fn()} testIDPrefix="vacina" selected="notSure" />
    );

    expect(getByTestId('vacina-not-sure').props.accessibilityState).toEqual({ selected: true });
    expect(getByTestId('vacina-up-to-date').props.accessibilityState).toEqual({ selected: false });
  });

  it('sem `selected`, nenhuma opção nasce marcada', async () => {
    const { getByTestId } = await render(
      <ChoiceList options={opcoes} onSelect={jest.fn()} testIDPrefix="vacina" />
    );

    expect(getByTestId('vacina-up-to-date').props.accessibilityState).toEqual({ selected: false });
    expect(getByTestId('vacina-not-sure').props.accessibilityState).toEqual({ selected: false });
  });

  it('o hint só aparece na opção que tem hint', async () => {
    const { getByText, queryByText } = await render(
      <ChoiceList options={opcoes} onSelect={jest.fn()} testIDPrefix="vacina" />
    );

    expect(getByText('A gente confere depois')).toBeTruthy();
    expect(queryByText('Em dia')).toBeTruthy();
  });
});
