import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import '@/i18n';
import { colors } from '@/constants/tokens';
import { EmptyState } from './EmptyState';

function packedColor(hex: string): { type: 0; payload: number } {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { type: 0, payload: ((255 << 24) | (r << 16) | (g << 8) | b) >>> 0 };
}

describe('EmptyState', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renderiza título e corpo', async () => {
    const { getByText } = await render(
      <EmptyState testID="es" title="Carteirinha novinha" body="Ainda não conheço as vacinas" />,
    );
    expect(getByText('Carteirinha novinha')).toBeTruthy();
    expect(getByText('Ainda não conheço as vacinas')).toBeTruthy();
  });

  it('renderiza o blob e o mascote na variante full (default)', async () => {
    const { queryByTestId } = await render(<EmptyState testID="es" title="t" body="b" />);
    expect(queryByTestId('es-blob', { includeHiddenElements: true })).toBeTruthy();
    expect(queryByTestId('es-mascot')).toBeTruthy();
  });

  it('variante compact não renderiza o blob', async () => {
    const { queryByTestId } = await render(<EmptyState testID="es" variant="compact" title="t" body="b" />);
    expect(queryByTestId('es-blob', { includeHiddenElements: true })).toBeNull();
    expect(queryByTestId('es-mascot', { includeHiddenElements: true })).toBeTruthy();
  });

  it('renderiza o CTA só quando ctaLabel + onPressCta são passados', async () => {
    const onPressCta = jest.fn();
    const { queryByTestId, rerender } = await render(<EmptyState testID="es" title="t" body="b" />);
    expect(queryByTestId('es-cta')).toBeNull();

    await rerender(<EmptyState testID="es" title="t" body="b" ctaLabel="Adicionar vacina" onPressCta={onPressCta} />);
    expect(queryByTestId('es-cta')).toBeTruthy();
  });

  it('tint peach (default) usa brand-peach no blob; tint mint usa mint (não mint-soft — blob orgânico, não disco chapado)', async () => {
    const { getByTestId, rerender } = await render(<EmptyState testID="es" title="t" body="b" />);
    expect(getByTestId('es-blob-shape', { includeHiddenElements: true }).props.fill).toEqual(
      packedColor(colors['brand-peach']),
    );

    await rerender(<EmptyState testID="es" title="t" body="b" tint="mint" />);
    expect(getByTestId('es-blob-shape', { includeHiddenElements: true }).props.fill).toEqual(
      packedColor(colors.mint),
    );
  });

  it('tint peach usa blob-a; tint mint usa blob-b (formas diferentes, spec-03 §2 apêndice §6c)', async () => {
    const { getByTestId, rerender } = await render(<EmptyState testID="es" title="t" body="b" />);
    const peachPath = getByTestId('es-blob-shape', { includeHiddenElements: true }).props.d;

    await rerender(<EmptyState testID="es" title="t" body="b" tint="mint" />);
    const mintPath = getByTestId('es-blob-shape', { includeHiddenElements: true }).props.d;

    expect(peachPath).toBeTruthy();
    expect(mintPath).toBeTruthy();
    expect(peachPath).not.toBe(mintPath);
  });

  it('usa portraitUrl (Companheiro) quando fornecido, em vez do mascote de marca', async () => {
    const { getByTestId } = await render(
      <EmptyState testID="es" title="t" body="b" portraitUrl="https://example.com/pet.png" />,
    );
    expect(getByTestId('es-mascot').props.source).toEqual([{ uri: 'https://example.com/pet.png' }]);
  });

  it('blob é decorativo pro leitor de tela (Android e iOS)', async () => {
    const { getByTestId } = await render(<EmptyState testID="es" title="t" body="b" />);
    const blob = getByTestId('es-blob', { includeHiddenElements: true });
    expect(blob.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(blob.props.accessibilityElementsHidden).toBe(true);
  });

  it('compact usa o emoji sorriso por padrão, e sono só quando a pose é sleeping (spec-10 §3, #395)', async () => {
    const { getByTestId, rerender } = await render(
      <EmptyState testID="es" variant="compact" title="t" body="b" expression="happy" />,
    );
    const sorriso = getByTestId('es-mascot', { includeHiddenElements: true });
    expect(sorriso.props.accessibilityLabel).not.toBe('Nino');
    expect(sorriso.props.source).toBeTruthy();
    const sorrisoSource = JSON.stringify(sorriso.props.source);

    await rerender(
      <EmptyState testID="es" variant="compact" title="t" body="b" expression="sleeping" />,
    );
    const sono = getByTestId('es-mascot', { includeHiddenElements: true });
    expect(sono.props.accessibilityLabel).not.toBe('Nino');
    expect(sono.props.source).toBeTruthy();
    expect(JSON.stringify(sono.props.source)).not.toBe(sorrisoSource);
  });

  it('compact cai no emoji sorriso (não quebra) pra pose sem par definido na spec-10 §3', async () => {
    const { getByTestId } = await render(
      <EmptyState testID="es" variant="compact" title="t" body="b" expression="resting" />,
    );
    expect(getByTestId('es-mascot', { includeHiddenElements: true }).props.source).toBeTruthy();
  });

  it('variante full continua com o mascote de corpo inteiro, não o emoji (compact não vaza pra full)', async () => {
    const { getByTestId } = await render(
      <EmptyState testID="es" variant="full" title="t" body="b" expression="happy" />,
    );
    expect(getByTestId('es-mascot').props.accessibilityLabel).toBe('Nino');
  });
});
