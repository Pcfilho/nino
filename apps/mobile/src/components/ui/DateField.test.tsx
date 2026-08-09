jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import '@/i18n';

import { DateField } from './DateField';

function countNodes(tree: unknown, type: string): number {
  const nodes = Array.isArray(tree) ? tree : [tree];
  let total = 0;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown };
    if (candidate.type === type) total += 1;
    if (candidate.children) total += countNodes(candidate.children, type);
  }
  return total;
}

describe('DateField (#404, regra 2: widget nativo de verdade, não calendário desenhado à mão)', () => {
  const realPlatformOS = Platform.OS;

  afterEach(() => {
    Platform.OS = realPlatformOS;
    jest.restoreAllMocks();
  });

  describe('iOS', () => {
    beforeEach(() => {
      Platform.OS = 'ios';
    });

    it('renderiza o RNDateTimePicker nativo em modo compact — nenhum TextInput, nenhuma grade de dias própria', async () => {
      const screen = await render(
        <DateField testID="date-field" label="Data" value="2026-07-20" onChange={jest.fn()} />
      );

      const tree = screen.toJSON();
      expect(countNodes(tree, 'TextInput')).toBe(0);
      expect(countNodes(tree, 'RNDateTimePicker')).toBe(1);

      const picker = screen.getByTestId('date-field');
      expect(picker.props.mode).toBe('date');
      expect(picker.props.displayIOS).toBe('compact');
    });

    it('o onChange nativo do RNDateTimePicker (timestamp cru do evento) vira ISO no callback público', async () => {
      const onChange = jest.fn();
      const screen = await render(
        <DateField testID="date-field" label="Data" value="2026-07-20" onChange={onChange} />
      );

      await fireEvent(screen.getByTestId('date-field'), 'change', {
        nativeEvent: { timestamp: new Date(2026, 6, 15).getTime() },
      });

      expect(onChange).toHaveBeenCalledWith('2026-07-15');
    });

    it('dispensar o popover sem escolher (onPickerDismiss) não chama o callback público', async () => {
      const onChange = jest.fn();
      const screen = await render(
        <DateField testID="date-field" label="Data" value="2026-07-20" onChange={onChange} />
      );

      await fireEvent(screen.getByTestId('date-field'), 'pickerDismiss');

      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('Android', () => {
    beforeEach(() => {
      Platform.OS = 'android';
    });

    it('não monta o RNDateTimePicker direto — o gatilho é a própria linha, o diálogo é imperativo', async () => {
      const screen = await render(
        <DateField testID="date-field" label="Data" value="2026-07-20" onChange={jest.fn()} />
      );

      expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
      expect(countNodes(screen.toJSON(), 'RNDateTimePicker')).toBe(0);
      expect(screen.getByTestId('date-field')).toBeTruthy();
    });

    it('toca a linha: chama DateTimePickerAndroid.open com o valor atual, e o onChange dele vira ISO no callback público', async () => {
      const onChange = jest.fn();
      const openSpy = jest.spyOn(DateTimePickerAndroid, 'open').mockImplementation(() => {});
      const screen = await render(
        <DateField testID="date-field" label="Data" value="2026-07-20" onChange={onChange} />
      );

      await fireEvent.press(screen.getByTestId('date-field'));

      expect(openSpy).toHaveBeenCalledWith(
        expect.objectContaining({ mode: 'date', value: new Date(2026, 6, 20) })
      );
      const { onChange: nativeOnChange } = openSpy.mock.calls[0][0];
      nativeOnChange?.({ type: 'set' } as never, new Date(2026, 6, 22));
      expect(onChange).toHaveBeenCalledWith('2026-07-22');
    });
  });

  it('erro de validação usa o pêssego de atenção (accent), nunca destructive (spec-02 §5 / spec-12 §3)', async () => {
    const screen = await render(
      <DateField
        testID="date-field"
        label="Data"
        value="2026-07-20"
        onChange={jest.fn()}
        error="Escolha uma data válida."
      />
    );

    const errorNode = screen.getByTestId('date-field-error');
    expect(errorNode.props.children).toBe('Escolha uma data válida.');
    expect(errorNode.props.className).toContain('accent');
    expect(errorNode.props.className).not.toContain('destructive');
  });

  it('sem erro, não renderiza o nó de erro', async () => {
    const screen = await render(
      <DateField testID="date-field" label="Data" value="2026-07-20" onChange={jest.fn()} />
    );

    expect(screen.queryByTestId('date-field-error')).toBeNull();
  });
});
