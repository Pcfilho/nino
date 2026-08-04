import { fireEvent, render } from '@testing-library/react-native';

import { ChoiceList } from './ChoiceList';

// Promovido de `screens/NinoInterview/components/InterviewShell.tsx`: o componente sempre foi
// genérico (tipo paramétrico, estado selecionado, resposta por toque) e nada nele era da
// entrevista. Estes testes são a cerca do que justificou a promoção.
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

  // Sem isto, voltar (spec-06 §9.5) devolve o tutor a uma tela idêntica à primeira vez: ele tem
  // que lembrar de cabeça no que tocou, e corrigir vira adivinhação.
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
