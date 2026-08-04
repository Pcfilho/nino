import { render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { colors } from '@/constants/tokens';
import { Confetti } from './Confetti';

const ALLOWED_COLORS = [colors['brand-peach'], colors.mint, colors.sage, colors.primary];

function flattenStyle(style: unknown): Record<string, unknown> {
  return Object.assign({}, ...(Array.isArray(style) ? style : [style]));
}

describe('Confetti', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renderiza 8 partículas por padrão quando active', async () => {
    const { findAllByTestId } = await render(<Confetti testID="confetti" active />);
    const particles = await findAllByTestId('confetti-particle');
    expect(particles).toHaveLength(8);
  });

  it('respeita particleCount customizado', async () => {
    const { findAllByTestId } = await render(<Confetti testID="confetti" active particleCount={5} />);
    const particles = await findAllByTestId('confetti-particle');
    expect(particles).toHaveLength(5);
  });

  it('usa só cores dos tokens (brand-peach/mint/sage/primary)', async () => {
    const { findAllByTestId } = await render(<Confetti testID="confetti" active />);
    const particles = await findAllByTestId('confetti-particle');
    for (const particle of particles) {
      const { backgroundColor } = flattenStyle(particle.props.style);
      expect(ALLOWED_COLORS).toContain(backgroundColor);
    }
  });

  it('não renderiza nada com Reduce Motion ativo', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const { queryByTestId } = await render(<Confetti testID="confetti" active />);
    await waitFor(() => expect(queryByTestId('confetti')).toBeNull());
  });
});
