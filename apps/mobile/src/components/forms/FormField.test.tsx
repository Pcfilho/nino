import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { FormField } from './FormField';

describe('FormField', () => {
  it('rotula o filho e o mantém na árvore', async () => {
    const screen = await render(
      <FormField label="Data da medição" testID="campo-data">
        <Text testID="widget">picker</Text>
      </FormField>
    );

    expect(screen.getByText('Data da medição')).toBeTruthy();
    expect(screen.getByTestId('campo-data')).toBeTruthy();
    expect(screen.getByTestId('widget')).toBeTruthy();
  });

  // A razão de o componente existir: o rótulo de um `DateField` tem que ter a MESMA grafia do
  // rótulo de um `TextField` ao lado dele (papel `label` do §4, 15 medium). Foram cinco grafias
  // de "isto é um rótulo" que motivaram o §1 do doc — se este par divergir, ele volta.
  it('usa o papel `label` — a mesma grafia do rótulo do TextField', async () => {
    const screen = await render(
      <FormField label="Porte">
        <Text>chips</Text>
      </FormField>
    );

    const className = screen.getByText('Porte').props.className;
    expect(className).toContain('text-sm');
    expect(className).toContain('font-medium');
  });

  it('a affordance da linha do rótulo aparece ao lado dele, não no lugar dele', async () => {
    const screen = await render(
      <FormField label="Porte" action={<Text testID="ajuda">?</Text>}>
        <Text testID="chips">chips</Text>
      </FormField>
    );

    expect(screen.getByText('Porte')).toBeTruthy();
    expect(screen.getByTestId('ajuda')).toBeTruthy();
    expect(screen.getByTestId('chips')).toBeTruthy();
  });
});
