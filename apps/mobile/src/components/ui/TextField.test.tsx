import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors } from '@/constants/tokens';
import { contrastRatio, hexToRgb } from '@/lib/contrast';

import { TextField, type TextFieldProps } from './TextField';

const AA_TEXTO_NORMAL = 4.5;

describe('TextField', () => {
  it('deriva os testIDs do rótulo e da dica a partir do testID do campo', async () => {
    const screen = await render(
      <TextField testID="pet-name" label="Nome" hint="Até 40 letras" value="" onChangeText={jest.fn()} />
    );

    expect(screen.getByTestId('pet-name-label').props.children).toBe('Nome');
    expect(screen.getByTestId('pet-name-hint').props.children).toBe('Até 40 letras');
    // Grafia dos papéis `label` (15 medium) e `caption` (12 ink-soft) do §4 — se o rótulo cair no
    // corpo de 17 por descuido, o campo continua funcionando e só a escala quebra, em silêncio.
    expect(screen.getByTestId('pet-name-label').props.className).toContain('text-sm');
    expect(screen.getByTestId('pet-name-label').props.className).toContain('font-medium');
    expect(screen.getByTestId('pet-name-hint').props.className).toContain('text-xs');
    expect(screen.getByTestId('pet-name')).toBeTruthy();
    expect(screen.queryByTestId('pet-name-error')).toBeNull();
  });

  it('encaminha as props do TextInput — o campo continua sendo um TextInput, não um clone', async () => {
    const onChangeText = jest.fn();
    const screen = await render(
      <TextField
        testID="pet-name"
        label="Nome"
        value=""
        onChangeText={onChangeText}
        placeholder="Ex.: Bidu"
        maxLength={40}
      />
    );

    const input = screen.getByTestId('pet-name');
    await fireEvent.changeText(input, 'Mel');

    expect(onChangeText).toHaveBeenCalledWith('Mel');
    expect(input.props.placeholder).toBe('Ex.: Bidu');
    expect(input.props.maxLength).toBe(40);
    // Sem `accessibilityLabel` próprio, o rótulo visível vira o nome acessível do campo.
    expect(input.props.accessibilityLabel).toBe('Nome');
  });

  // #570 (TestFlight build 20, "não consigo ler o placeholder"): sem `placeholderTextColor` quem
  // escolhe a cor é o UIKit, e ela mede 1,73:1 sobre o card. A cor ser FIXA é o ponto do
  // componente — um campo que aceitasse a cor do chamador reabriria o defeito uma tela de cada vez.
  describe('placeholder — cor fixa, não é parâmetro', () => {
    it('usa ink-soft e ignora a cor que o chamador tentar impor', async () => {
      // O `Omit` no tipo só protege quem compila; este é o chamador que atravessou o tipo (JS, um
      // `any`, um spread de props montado em runtime). A garantia real é a ORDEM no JSX.
      const forcado = {
        testID: 'pet-name',
        label: 'Nome',
        placeholderTextColor: '#FF0000',
      } as unknown as TextFieldProps;
      const screen = await render(<TextField {...forcado} />);

      expect(screen.getByTestId('pet-name').props.placeholderTextColor).toBe(colors['ink-soft']);
    });

    it('ink-soft passa AA sobre o card; ink-mute, o vizinho mais claro, reprova', () => {
      const CARD = hexToRgb(colors.card);

      expect(contrastRatio(hexToRgb(colors['ink-soft']), CARD)).toBeGreaterThanOrEqual(
        AA_TEXTO_NORMAL
      );
      expect(contrastRatio(hexToRgb(colors['ink-mute']), CARD)).toBeLessThan(AA_TEXTO_NORMAL);
    });
  });

  describe('erro', () => {
    it('mostra a mensagem no nó derivado, com o pêssego de atenção e nunca destructive', async () => {
      const screen = await render(
        <TextField
          testID="weight-value"
          label="Peso"
          error="Peso fora da faixa."
          value=""
          onChangeText={jest.fn()}
        />
      );

      const erro = screen.getByTestId('weight-value-error');
      expect(erro.props.children).toBe('Peso fora da faixa.');
      expect(erro.props.className).toContain('accent');
      expect(erro.props.className).not.toContain('destructive');
    });

    it('o erro também aparece NO campo: a hairline vira perímetro de atenção', async () => {
      const neutro = await render(
        <TextField testID="weight-value" label="Peso" value="" onChangeText={jest.fn()} />
      );
      const invalido = await render(
        <TextField
          testID="weight-value-2"
          label="Peso"
          error="Peso fora da faixa."
          value=""
          onChangeText={jest.fn()}
        />
      );

      expect(neutro.getByTestId('weight-value').props.className).toContain('border-border');
      const className = invalido.getByTestId('weight-value-2').props.className;
      expect(className).toContain('border-accent');
      expect(className).not.toContain('border-border');
      expect(className).not.toContain('destructive');
    });
  });

  it('monta a casca canônica do campo — a string que estava copiada em 14 arquivos', async () => {
    const screen = await render(
      <TextField testID="pet-name" label="Nome" value="" onChangeText={jest.fn()} />
    );

    const input = screen.getByTestId('pet-name');
    for (const classe of ['rounded-card', 'border-border', 'bg-card', 'px-4', 'py-4', 'text-foreground']) {
      expect(input.props.className).toContain(classe);
    }
    // O squircle do iOS não tem className (mesmo caso do Card.tsx) — some no primeiro `style`
    // avulso que alguém passar, então a cerca precisa olhar o estilo achatado.
    expect(StyleSheet.flatten(input.props.style).borderCurve).toBe('continuous');
  });

  it('className do chamador soma à casca em vez de substituí-la', async () => {
    const screen = await render(
      <TextField
        testID="notes"
        label="Notas"
        className="h-24"
        multiline
        value=""
        onChangeText={jest.fn()}
      />
    );

    expect(screen.getByTestId('notes').props.className).toContain('h-24');
    expect(screen.getByTestId('notes').props.className).toContain('bg-card');
  });
});
