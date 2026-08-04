import { render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { Sparkles } from './Sparkles';

describe('Sparkles', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renderiza 3 pontos por padrão', async () => {
    const { findAllByTestId } = await render(<Sparkles testID="sparkles" active />);
    const points = await findAllByTestId('sparkles-point');
    expect(points).toHaveLength(3);
  });

  it('respeita count customizado', async () => {
    const { findAllByTestId } = await render(<Sparkles testID="sparkles" active count={2} />);
    const points = await findAllByTestId('sparkles-point');
    expect(points).toHaveLength(2);
  });

  it('não renderiza nada com Reduce Motion ativo', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const { queryByTestId } = await render(<Sparkles testID="sparkles" active />);
    await waitFor(() => expect(queryByTestId('sparkles')).toBeNull());
  });

  it('é decorativo pro leitor de tela', async () => {
    const { getByTestId } = await render(<Sparkles testID="sparkles" active />);
    expect(getByTestId('sparkles').props.pointerEvents).toBe('none');
  });
});
