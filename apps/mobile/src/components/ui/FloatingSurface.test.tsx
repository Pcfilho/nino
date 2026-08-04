import { render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { colors } from '@/constants/tokens';
import { FloatingSurface } from './FloatingSurface';

const mockIsGlassEffectAPIAvailable = jest.fn(() => true);
const mockIsLiquidGlassAvailable = jest.fn(() => true);
const mockGlassView = jest.fn((props: Record<string, unknown>) => {
  const { View } = require('react-native');
  return (
    <View testID={props.testID as string} accessibilityHint="glass-mock">
      {props.children as React.ReactNode}
    </View>
  );
});
jest.mock('expo-glass-effect', () => ({
  GlassView: (props: Record<string, unknown>) => mockGlassView(props),
  isGlassEffectAPIAvailable: () => mockIsGlassEffectAPIAvailable(),
  isLiquidGlassAvailable: () => mockIsLiquidGlassAvailable(),
}));

jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return {
    BlurView: (props: Record<string, unknown>) => (
      <View testID={props.testID as string} accessibilityHint="blur-mock" style={props.style as object}>
        {props.children as React.ReactNode}
      </View>
    ),
  };
});

describe('FloatingSurface', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
    mockIsGlassEffectAPIAvailable.mockReturnValue(true);
    mockIsLiquidGlassAvailable.mockReturnValue(true);
    mockGlassView.mockClear();
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });

  afterEach(() => {
    Platform.OS = 'ios';
    jest.restoreAllMocks();
  });

  it('renderiza GlassView quando a API + o componente estão disponíveis e sem reduce transparency', async () => {
    const { getByTestId } = await render(
      <FloatingSurface testID="fs" tintColor="#ABCDEF" glassStyle="clear">
        {null}
      </FloatingSurface>,
    );

    expect(getByTestId('fs').props.accessibilityHint).toBe('glass-mock');
    expect(mockGlassView).toHaveBeenCalledWith(
      expect.objectContaining({ tintColor: '#ABCDEF', glassEffectStyle: 'clear' }),
    );
  });

  it('cai pro blur no iOS quando isGlassEffectAPIAvailable() é false (evita crash em beta do iOS 26)', async () => {
    mockIsGlassEffectAPIAvailable.mockReturnValue(false);

    const { getByTestId } = await render(<FloatingSurface testID="fs">{null}</FloatingSurface>);

    expect(getByTestId('fs').props.accessibilityHint).toBe('blur-mock');
    expect(mockGlassView).not.toHaveBeenCalled();
  });

  it('cai pro blur no iOS quando isLiquidGlassAvailable() é false (iOS<26)', async () => {
    mockIsLiquidGlassAvailable.mockReturnValue(false);

    const { getByTestId } = await render(<FloatingSurface testID="fs">{null}</FloatingSurface>);

    expect(getByTestId('fs').props.accessibilityHint).toBe('blur-mock');
  });

  it('cai pro sólido no Android e nunca simula glass, mesmo com API disponível', async () => {
    Platform.OS = 'android';

    const { getByTestId } = await render(
      <FloatingSurface testID="fs" tintColor="#112233">
        {null}
      </FloatingSurface>,
    );

    const surface = getByTestId('fs');
    expect(surface.props.accessibilityHint).toBeUndefined();
    expect(mockGlassView).not.toHaveBeenCalled();
    const flatStyle = [surface.props.style].flat();
    expect(flatStyle).toContainEqual(expect.objectContaining({ backgroundColor: '#112233' }));
  });

  it('força superfície sólida quando reduce transparency está ativo, mesmo com glass disponível', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);

    const { getByTestId } = await render(<FloatingSurface testID="fs">{null}</FloatingSurface>);

    await waitFor(() => {
      expect(getByTestId('fs').props.accessibilityHint).toBeUndefined();
    });
  });

  it('usa a cor de card dos tokens como tintColor padrão', async () => {
    await render(<FloatingSurface testID="fs">{null}</FloatingSurface>);

    expect(mockGlassView).toHaveBeenCalledWith(expect.objectContaining({ tintColor: colors.card }));
  });
});
