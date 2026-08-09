jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockRouterPush = jest.fn();
const mockRouterReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockRouterPush(...args),
    replace: (...args: unknown[]) => mockRouterReplace(...args),
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { PlanScreen } from './index';

describe('PlanScreen (#41, plano personalizado pós-reveal)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterPush.mockClear();
    mockRouterReplace.mockClear();
    useOnboardingStore.getState().reset();
  });

  it('dispara plan_viewed ao montar', async () => {
    await act(async () => {
      render(<PlanScreen />);
    });

    expect(mockTrack).toHaveBeenCalledWith('plan_viewed');
  });

  it('personaliza o plano com o nome do pet coletado no quiz de onboarding', async () => {
    useOnboardingStore.getState().setPetName('Frajola');

    const { getAllByText } = await render(<PlanScreen />);

    expect(getAllByText(/Frajola/).length).toBeGreaterThan(0);
  });

  it('cai no nome genérico quando o onboarding não foi preenchido (ex.: bypass de teste)', async () => {
    const { getAllByText } = await render(<PlanScreen />);

    expect(getAllByText(/seu pet/).length).toBeGreaterThan(0);
  });

  it('põe plan.intro no balão do NinoGuide, e não num parágrafo solto (#313)', async () => {
    useOnboardingStore.getState().setPetName('Frajola');

    const { getByTestId } = await render(<PlanScreen />);

    const bubble = getByTestId('nino-guide-bubble');
    expect(within(bubble).getByText(/^Montei o plano do Frajola/)).toBeTruthy();
    expect(bubble.props.accessibilityLabel).toContain('Montei o plano do Frajola');
  });

  it('fecha o funil no portão, e não sobra aresta pro paywall (#375)', async () => {
    const { getByTestId } = await render(<PlanScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('plan-continue'));
    });

    expect(mockRouterReplace).toHaveBeenCalledWith('/');
    expect(mockRouterPush).not.toHaveBeenCalledWith('/paywall');
    expect(mockRouterReplace).not.toHaveBeenCalledWith('/paywall');
  });
});
