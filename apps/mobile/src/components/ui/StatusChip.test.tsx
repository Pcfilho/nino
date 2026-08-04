import { render } from '@testing-library/react-native';

import { StatusChip, type StatusChipStatus } from './StatusChip';

const STATUSES: StatusChipStatus[] = ['up_to_date', 'due_soon', 'overdue', 'not_registered'];

function classNameOf(element: { props: { className?: string } }): string {
  return element.props.className ?? '';
}

describe('StatusChip', () => {
  it.each(STATUSES)('renderiza rótulo e testID no status %s', async (status) => {
    const { getByTestId, getByText } = await render(
      <StatusChip testID="chip" status={status} label="V10 vence em 5 dias" />,
    );

    expect(getByTestId('chip')).toBeTruthy();
    expect(getByText('V10 vence em 5 dias')).toBeTruthy();
  });

  it('up_to_date usa mint-soft com rótulo sage-ink e ponto success', async () => {
    const { getByTestId, getByText } = await render(
      <StatusChip testID="chip" status="up_to_date" label="4 vacinas · em dia" />,
    );

    expect(classNameOf(getByTestId('chip'))).toContain('bg-mint-soft');
    expect(classNameOf(getByText('4 vacinas · em dia'))).toContain('text-sage-ink');
    expect(classNameOf(getByTestId('chip-dot', { includeHiddenElements: true }))).toContain(
      'bg-success',
    );
  });

  // `padroes-de-tela.md` §7: vermelho como SINAL, nunca como TEXTO — `destructive` mede 3,4:1
  // sobre papel e reprovaria AA. A asserção precisa das DUAS pontas (o ponto é vermelho E o
  // rótulo não é), senão passaria numa versão que pintasse a frase inteira de vermelho.
  it('overdue põe o vermelho no PONTO e nunca no texto (AA)', async () => {
    const label = 'A dose do Thor está esperando';
    const { getByTestId, getByText } = await render(
      <StatusChip testID="chip" status="overdue" label={label} />,
    );

    expect(classNameOf(getByTestId('chip-dot', { includeHiddenElements: true }))).toContain(
      'bg-destructive',
    );
    expect(classNameOf(getByTestId('chip'))).toContain('bg-muted');
    expect(classNameOf(getByText(label))).not.toContain('destructive');
    expect(classNameOf(getByText(label))).toContain('font-semibold');
  });

  it('due_soon usa o pêssego de atenção, não o vermelho', async () => {
    const { getByTestId } = await render(
      <StatusChip testID="chip" status="due_soon" label="vence em 5 dias" />,
    );

    expect(classNameOf(getByTestId('chip'))).toContain('bg-accent');
    expect(classNameOf(getByTestId('chip'))).not.toContain('destructive');
  });

  it('not_registered é neutro e sem ponto — ausência de registro não é pendência', async () => {
    const { getByTestId, queryByTestId, getByText } = await render(
      <StatusChip testID="chip" status="not_registered" label="sem registro" />,
    );

    expect(classNameOf(getByTestId('chip'))).toContain('bg-muted');
    expect(classNameOf(getByText('sem registro'))).toContain('text-ink-soft');
    expect(queryByTestId('chip-dot', { includeHiddenElements: true })).toBeNull();
  });

  // spec-12 §6: o ponto é decorativo pro VoiceOver — a informação já está no rótulo.
  it('o ponto semântico é decorativo para o leitor de tela (Android e iOS)', async () => {
    const { getByTestId } = await render(
      <StatusChip testID="chip" status="overdue" label="esperando" />,
    );
    const dot = getByTestId('chip-dot', { includeHiddenElements: true });

    expect(dot.props.accessibilityElementsHidden).toBe(true);
    expect(dot.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  // ADR 0007 regra 2: o chip carrega a saliência médica, mas nunca escreve a frase — quem
  // escreve é a tela. Um primitivo que montasse copy sozinho tiraria a regra de tom do lugar
  // onde ela é cobrável.
  it('não inventa copy: só renderiza o label que recebe', async () => {
    const { queryByText } = await render(
      <StatusChip testID="chip" status="overdue" label="esperando" />,
    );

    expect(queryByText('esperando')).toBeTruthy();
    expect(queryByText('overdue')).toBeNull();
  });
});
