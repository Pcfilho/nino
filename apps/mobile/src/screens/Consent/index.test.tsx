jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

const mockRouterBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
  useLocalSearchParams: () => mockLocalSearchParams,
}));

let mockLocalSearchParams: { source?: string } = {};

const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Linking, StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';
import { CONSENT_POLICY_URL, CONSENT_POLICY_VERSION } from '@/lib/consent';
import { useConsentStore } from '@/stores/useConsentStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { ConsentScreen } from './index';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

const mockOpenURL = jest
  .spyOn(Linking, 'openURL')
  .mockImplementation(async () => undefined as unknown as void);

describe('ConsentScreen (#338, rota /consent)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockOpenURL.mockClear();
    mockRouterBack.mockClear();
    mockLocalSearchParams = { source: 'capture' };
    useConsentStore.setState({ consent: null });
    useSheetReturnStore.setState({ consentResolution: null });
  });

  it('dispara consent_viewed uma vez, no mount', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    expect(getByTestId('consent-sheet')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('consent_viewed');
    expect(mockTrack.mock.calls.filter(([event]) => event === 'consent_viewed')).toHaveLength(1);
  });

  it('não aceita sem o gesto explícito: o botão nasce desarmado e não grava Consent', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    expect(getByTestId('consent-continue').props.accessibilityState.disabled).toBe(true);
    await press(getByTestId('consent-continue'));

    expect(useConsentStore.getState().consent).toBeNull();
    expect(mockRouterBack).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalledWith('consent_accepted', expect.anything());
  });

  it('aceitar grava o Consent do contrato, resolve por "capture" e volta', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    const before = Date.now();
    await press(getByTestId('consent-checkbox'));
    await press(getByTestId('consent-continue'));
    const after = Date.now();

    const consent = useConsentStore.getState().consent;
    expect(consent?.policyVersion).toBe(CONSENT_POLICY_VERSION);
    const acceptedAt = Date.parse(consent?.acceptedAt ?? '');
    expect(Number.isNaN(acceptedAt)).toBe(false);
    expect(acceptedAt).toBeGreaterThanOrEqual(before - 1000);
    expect(acceptedAt).toBeLessThanOrEqual(after + 1000);
    expect(mockTrack).toHaveBeenCalledWith('consent_accepted', {
      policy_version: CONSENT_POLICY_VERSION,
    });
    expect(useSheetReturnStore.getState().consentResolution).toEqual({
      source: 'capture',
      accepted: true,
    });
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
  });

  it('resolve pela porta certa: source=onboarding chega marcado como onboarding', async () => {
    mockLocalSearchParams = { source: 'onboarding' };
    const { getByTestId } = await render(<ConsentScreen />);

    await press(getByTestId('consent-checkbox'));
    await press(getByTestId('consent-continue'));

    expect(useSheetReturnStore.getState().consentResolution).toEqual({
      source: 'onboarding',
      accepted: true,
    });
  });

  it('dois toques em "continuar" no mesmo batch registram um único aceite', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    await press(getByTestId('consent-checkbox'));
    await act(async () => {
      fireEvent.press(getByTestId('consent-continue'));
      fireEvent.press(getByTestId('consent-continue'));
    });

    expect(mockTrack.mock.calls.filter(([event]) => event === 'consent_accepted')).toHaveLength(1);
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
  });

  it('"agora não" resolve como recusa, sem Consent, e volta', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    await press(getByTestId('consent-not-now'));

    expect(useConsentStore.getState().consent).toBeNull();
    expect(useSheetReturnStore.getState().consentResolution).toEqual({
      source: 'capture',
      accepted: false,
    });
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('consent_declined', {
      policy_version: CONSENT_POLICY_VERSION,
    });
    expect(mockTrack).not.toHaveBeenCalledWith('consent_accepted', expect.anything());
  });

  it('desmontar sem tocar em nada (fechamento por gesto) resolve como recusa', async () => {
    const { unmount } = await render(<ConsentScreen />);

    await act(async () => {
      unmount();
    });

    expect(useConsentStore.getState().consent).toBeNull();
    expect(useSheetReturnStore.getState().consentResolution).toEqual({
      source: 'capture',
      accepted: false,
    });
    expect(mockTrack).toHaveBeenCalledWith('consent_declined', {
      policy_version: CONSENT_POLICY_VERSION,
    });
  });

  it('desmontar depois de um aceite explícito não resolve de novo como recusa', async () => {
    const { getByTestId, unmount } = await render(<ConsentScreen />);

    await press(getByTestId('consent-checkbox'));
    await press(getByTestId('consent-continue'));
    mockTrack.mockClear();

    await act(async () => {
      unmount();
    });

    expect(mockTrack).not.toHaveBeenCalledWith('consent_declined', expect.anything());
    expect(useSheetReturnStore.getState().consentResolution).toEqual({
      source: 'capture',
      accepted: true,
    });
  });

  it('preserva o link da política', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    await press(getByTestId('consent-policy-link'));

    expect(mockOpenURL).toHaveBeenCalledWith(CONSENT_POLICY_URL);
  });

  it('afasta as ações do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<ConsentScreen />);

    const style = StyleSheet.flatten(getByTestId('consent-sheet').props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });
});
