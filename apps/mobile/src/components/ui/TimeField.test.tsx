jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import '@/i18n';

import { TimeField } from './TimeField';

// Conta nós de um tipo nativo na árvore de `toJSON()` — mesmo helper de `DateField.test.tsx`.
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

// #404 (regra 2/3): mesma cerca do `DateField` — prova o widget nativo de VERDADE (`mode="time"`),
// não um TextInput de texto livre nem uma UI desenhada à mão.
describe('TimeField (#404, regra 2/3: widget nativo de tempo, mesma peça do DateField)', () => {
  const realPlatformOS = Platform.OS;

  afterEach(() => {
    Platform.OS = realPlatformOS;
    jest.restoreAllMocks();
  });

  describe('iOS', () => {
    beforeEach(() => {
      Platform.OS = 'ios';
    });

    it('renderiza o RNDateTimePicker nativo em modo time compact — nenhum TextInput', async () => {
      const screen = await render(
        <TimeField testID="time-field" label="Horário" value="08:00" onChange={jest.fn()} />
      );

      const tree = screen.toJSON();
      expect(countNodes(tree, 'TextInput')).toBe(0);
      expect(countNodes(tree, 'RNDateTimePicker')).toBe(1);

      const picker = screen.getByTestId('time-field');
      expect(picker.props.mode).toBe('time');
      expect(picker.props.displayIOS).toBe('compact');
    });

    it('o onChange nativo (timestamp cru) vira HH:mm no callback público', async () => {
      const onChange = jest.fn();
      const screen = await render(
        <TimeField testID="time-field" label="Horário" value="08:00" onChange={onChange} />
      );

      await fireEvent(screen.getByTestId('time-field'), 'change', {
        nativeEvent: { timestamp: new Date(1970, 0, 1, 20, 30).getTime() },
      });

      expect(onChange).toHaveBeenCalledWith('20:30');
    });

    it('dispensar o popover sem escolher não chama o callback público', async () => {
      const onChange = jest.fn();
      const screen = await render(
        <TimeField testID="time-field" label="Horário" value="08:00" onChange={onChange} />
      );

      await fireEvent(screen.getByTestId('time-field'), 'pickerDismiss');

      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('Android', () => {
    beforeEach(() => {
      Platform.OS = 'android';
    });

    it('não monta o RNDateTimePicker direto — o gatilho é a própria linha, o diálogo é imperativo', async () => {
      const screen = await render(
        <TimeField testID="time-field" label="Horário" value="08:00" onChange={jest.fn()} />
      );

      expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
      expect(countNodes(screen.toJSON(), 'RNDateTimePicker')).toBe(0);
      expect(screen.getByTestId('time-field')).toBeTruthy();
    });

    it('toca a linha: chama DateTimePickerAndroid.open em mode time, e o onChange dele vira HH:mm', async () => {
      const onChange = jest.fn();
      const openSpy = jest.spyOn(DateTimePickerAndroid, 'open').mockImplementation(() => {});
      const screen = await render(
        <TimeField testID="time-field" label="Horário" value="08:00" onChange={onChange} />
      );

      await fireEvent.press(screen.getByTestId('time-field'));

      expect(openSpy).toHaveBeenCalledWith(
        expect.objectContaining({ mode: 'time', value: new Date(1970, 0, 1, 8, 0, 0, 0) })
      );
      const { onChange: nativeOnChange } = openSpy.mock.calls[0][0];
      nativeOnChange?.({ type: 'set' } as never, new Date(1970, 0, 1, 12, 15));
      expect(onChange).toHaveBeenCalledWith('12:15');
    });
  });

  it('erro de validação usa o pêssego de atenção (accent), nunca destructive (spec-02 §5 / spec-12 §3)', async () => {
    const screen = await render(
      <TimeField
        testID="time-field"
        label="Horário"
        value="08:00"
        onChange={jest.fn()}
        error="Os horários não podem se repetir."
      />
    );

    const errorNode = screen.getByTestId('time-field-error');
    expect(errorNode.props.children).toBe('Os horários não podem se repetir.');
    expect(errorNode.props.className).toContain('accent');
    expect(errorNode.props.className).not.toContain('destructive');
  });

  it('sem erro, não renderiza o nó de erro', async () => {
    const screen = await render(
      <TimeField testID="time-field" label="Horário" value="08:00" onChange={jest.fn()} />
    );

    expect(screen.queryByTestId('time-field-error')).toBeNull();
  });
});
