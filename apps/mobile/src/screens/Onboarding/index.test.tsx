jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

jest.mock('@/components/ui/NinoMascot', () => ({
  NinoMascot: () => null,
}));

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
  }),
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { CONSENT_POLICY_VERSION } from '@/lib/consent';
import { useConsentStore } from '@/stores/useConsentStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { OnboardingScreen } from './index';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

// O welcome tem transição de saída (~220ms) antes do onNext, então a prova é esperada.
async function goToProof(getByTestId: (id: string) => unknown) {
  await press(getByTestId('onboarding-nino-cta'));
  await waitFor(() => expect(getByTestId('onboarding-proof-step')).toBeTruthy());
}

// A rota `/consent` não é montada neste teste (`OnboardingScreen` é renderizado isolado) — mesma
// técnica usada em `capture.test.tsx`: grava no `useConsentStore`/`useSheetReturnStore` exatamente
// o que a rota real gravaria antes de `router.back()`.
async function resolveConsentSheet(accepted: boolean) {
  await act(async () => {
    if (accepted) {
      useConsentStore.setState({
        consent: { acceptedAt: new Date().toISOString(), policyVersion: CONSENT_POLICY_VERSION },
      });
    }
    useSheetReturnStore.getState().resolveConsent({ source: 'onboarding', accepted });
  });
}

describe('OnboardingScreen — consent na rota /consent (#338, spec-06 §6)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockReplace.mockClear();
    mockPush.mockClear();
    useConsentStore.setState({ consent: null });
    useSheetReturnStore.setState({ consentResolution: null });
  });

  it('o CTA da prova navega para /consent e NÃO navega pra captura antes do aceite', async () => {
    const { getByTestId, queryByTestId } = await render(<OnboardingScreen />);
    await goToProof(getByTestId);

    expect(queryByTestId('consent-sheet')).toBeNull();

    await press(getByTestId('onboarding-proof-cta'));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/consent', params: { source: 'onboarding' } });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('aceitar guarda o Consent da sessão e só então entrega a captura', async () => {
    const { getByTestId } = await render(<OnboardingScreen />);
    await goToProof(getByTestId);
    await press(getByTestId('onboarding-proof-cta'));

    const before = Date.now();
    await resolveConsentSheet(true);
    const after = Date.now();

    const consent = useConsentStore.getState().consent;
    expect(consent?.policyVersion).toBe(CONSENT_POLICY_VERSION);
    const acceptedAt = Date.parse(consent?.acceptedAt ?? '');
    expect(Number.isNaN(acceptedAt)).toBe(false);
    expect(acceptedAt).toBeGreaterThanOrEqual(before - 1000);
    expect(acceptedAt).toBeLessThanOrEqual(after + 1000);
    expect(mockReplace).toHaveBeenCalledWith('/capture');
  });

  it('recusar volta pra prova sem penalidade, sem consent e sem beco sem saída', async () => {
    const { getByTestId } = await render(<OnboardingScreen />);
    await goToProof(getByTestId);
    await press(getByTestId('onboarding-proof-cta'));

    await resolveConsentSheet(false);

    expect(useConsentStore.getState().consent).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    // A tela de trás nunca saiu de vista, e o CTA volta a valer no toque seguinte.
    expect(getByTestId('onboarding-proof-step')).toBeTruthy();
    await press(getByTestId('onboarding-proof-cta'));
    expect(mockPush).toHaveBeenCalledTimes(2);
  });

  it('quem já aceitou nesta sessão não é perguntado de novo', async () => {
    useConsentStore.setState({
      consent: { acceptedAt: new Date().toISOString(), policyVersion: CONSENT_POLICY_VERSION },
    });
    const { getByTestId } = await render(<OnboardingScreen />);
    await goToProof(getByTestId);

    await press(getByTestId('onboarding-proof-cta'));

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/capture');
  });
});
