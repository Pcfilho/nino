import { fireEvent, render } from '@testing-library/react-native';

import { TraitChip } from './TraitChip';

// Promovido de `screens/NinoInterview/components/InterviewShell.tsx` — genérico desde sempre.
describe('TraitChip (ficha que se derruba no toque)', () => {
  it('toque chama onToggle', async () => {
    const onToggle = jest.fn();
    const { getByTestId } = await render(
      <TraitChip label="Siamês" kept onToggle={onToggle} testID="trait-siames" />
    );

    fireEvent.press(getByTestId('trait-siames'));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  // O estado LIGADO é o de repouso (a vision já veio com a ficha aceita), então quem foi
  // derrubado é que fica apagado. Inverter isso passa despercebido no diff e muda o sentido da
  // tela: o tutor deixaria de enxergar o que ele tirou.
  it('kept=false apaga a ficha (bg-muted + ink-mute), kept=true a mantém acesa', async () => {
    const { getByTestId, getByText, rerender } = await render(
      <TraitChip label="Siamês" kept onToggle={jest.fn()} testID="trait-siames" />
    );
    expect(getByTestId('trait-siames').props.className).toContain('bg-card');
    expect(getByText('Siamês').props.className).toContain('font-semibold');

    await rerender(<TraitChip label="Siamês" kept={false} onToggle={jest.fn()} testID="trait-siames" />);
    expect(getByTestId('trait-siames').props.className).toContain('bg-muted');
    expect(getByText('Siamês').props.className).toContain('text-ink-mute');
  });

  it('anuncia o estado por acessibilidade, não só por cor', async () => {
    const { getByTestId, rerender } = await render(
      <TraitChip label="Siamês" kept onToggle={jest.fn()} testID="trait-siames" />
    );
    expect(getByTestId('trait-siames').props.accessibilityState).toEqual({ selected: true });

    await rerender(<TraitChip label="Siamês" kept={false} onToggle={jest.fn()} testID="trait-siames" />);
    expect(getByTestId('trait-siames').props.accessibilityState).toEqual({ selected: false });
  });
});
