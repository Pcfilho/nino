jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockRouterReplace = jest.fn();
const mockRouterBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockSearchParams: { source?: string } = {};
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockRouterReplace(...args),
    back: (...args: unknown[]) => mockRouterBack(...args),
    canGoBack: () => mockCanGoBack(),
  },
  useLocalSearchParams: () => mockSearchParams,
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'mock-token' }),
}));
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (..._args: unknown[]) => ({ resolving: false, destination: '/onboarding' }),
}));

const mockPurchasePackage = jest.fn(async (..._args: unknown[]) => false);
const mockRestorePurchases = jest.fn(async (..._args: unknown[]) => undefined);
const mockBillingState: {
  isPro: boolean;
  loading: boolean;
  offerings: { current: { availablePackages: { identifier: string; product: { priceString: string } }[] } } | null;
} = { isPro: false, loading: false, offerings: null };
jest.mock('@/billing/BillingProvider', () => ({
  useBilling: () => ({
    isPro: mockBillingState.isPro,
    loading: mockBillingState.loading,
    offerings: mockBillingState.offerings,
    purchasePackage: (...args: unknown[]) => mockPurchasePackage(...args),
    restorePurchases: (...args: unknown[]) => mockRestorePurchases(...args),
  }),
}));

const REAL_OFFERINGS = {
  current: {
    availablePackages: [
      { identifier: '$rc_monthly', product: { priceString: 'R$ 21,90' } },
      { identifier: '$rc_annual', product: { priceString: 'R$ 129,90' } },
    ],
  },
};
const MISCONFIGURED_OFFERINGS = {
  current: {
    availablePackages: [{ identifier: 'monthly_wrong_id', product: { priceString: 'R$ 21,90' } }],
  },
};

import { act, fireEvent, render } from '@testing-library/react-native';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { PaywallScreen } from './index';

type JsonNode = { type?: string; props?: Record<string, unknown>; children?: unknown };

function findNode(tree: unknown, type: string): JsonNode | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as JsonNode;
    if (candidate.type === type) return candidate;
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
}

function containsTestId(tree: unknown, testID: string): boolean {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as JsonNode;
    if (candidate.props?.testID === testID) return true;
    if (candidate.children && containsTestId(candidate.children, testID)) return true;
  }
  return false;
}

describe('PaywallScreen (#41/#180, soft paywall pós-reveal)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterReplace.mockClear();
    mockRouterBack.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockSearchParams.source = undefined;
    mockPurchasePackage.mockClear();
    mockPurchasePackage.mockResolvedValue(false);
    mockRestorePurchases.mockClear();
    mockRestorePurchases.mockResolvedValue(undefined);
    mockBillingState.isPro = false;
    mockBillingState.loading = false;
    mockBillingState.offerings = null;
    useOnboardingStore.getState().reset();
  });

  it('dispara paywall_shown ao montar, com a porta de origem', async () => {
    mockSearchParams.source = 'pet_profile';
    await act(async () => {
      render(<PaywallScreen />);
    });

    expect(mockTrack).toHaveBeenCalledWith('paywall_shown', { source: 'pet_profile' });
  });

  it('sem param de origem (deep link direto), o evento diz "direct" em vez de mentir uma porta', async () => {
    await act(async () => {
      render(<PaywallScreen />);
    });

    expect(mockTrack).toHaveBeenCalledWith('paywall_shown', { source: 'direct' });
  });

  it('dispensa pelo ✕: dispara paywall_dismissed e volta pela pilha (o paywall é push, #502)', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-dismiss'));
    });

    expect(mockTrack).toHaveBeenCalledWith('paywall_dismissed', { plan: 'annual', source: 'direct' });
    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('renderiza "Agora não" como botão de texto visível — não só o ✕ em muted-foreground (anti-dark-pattern, Sherlock #180)', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-dismiss-link'));
    });

    expect(mockTrack).toHaveBeenCalledWith('paywall_dismissed', { plan: 'annual', source: 'direct' });
    expect(mockRouterBack).toHaveBeenCalled();
  });

  it('enquanto o billing ainda está carregando, o CTA fica desabilitado e mostra o loading genérico', async () => {
    mockBillingState.loading = true;
    const { getByTestId, getByText } = await render(<PaywallScreen />);

    expect(getByText('Carregando...')).toBeTruthy();
    expect(getByTestId('paywall-subscribe').props.accessibilityState.disabled).toBe(true);
  });

  it('sem offerings configuradas (sem key RevenueCat), o CTA fica desabilitado e rotulado "Em breve" com preço mock', async () => {
    const { getByTestId, getByText } = await render(<PaywallScreen />);

    expect(getByText('Em breve')).toBeTruthy();
    expect(getByText('R$ 19,90/mês')).toBeTruthy();
    expect(getByTestId('paywall-subscribe').props.accessibilityState.disabled).toBe(true);
  });

  it('offerings existem mas o pacote do plano selecionado não bate com nenhum identifier conhecido: NUNCA mostra o preço mock com CTA habilitado (Sherlock #180, achado #1)', async () => {
    mockBillingState.offerings = MISCONFIGURED_OFFERINGS;
    const { getByTestId, getAllByText, queryByText } = await render(<PaywallScreen />);

    expect(getAllByText('Indisponível').length).toBeGreaterThan(0);
    expect(queryByText('R$ 119,90/ano')).toBeNull();
    expect(getByTestId('paywall-subscribe').props.accessibilityState.disabled).toBe(true);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-subscribe'));
    });
    expect(mockPurchasePackage).not.toHaveBeenCalled();
  });

  it('compra o pacote anual por padrão quando o catálogo bate com os IDs esperados (anual-first, docs/product/monetization.md)', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-subscribe'));
    });

    expect(mockPurchasePackage).toHaveBeenCalledWith('$rc_annual');
  });

  it('troca pro pacote mensal quando esse plano é selecionado', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-plan-monthly'));
    });
    await act(async () => {
      fireEvent.press(getByTestId('paywall-subscribe'));
    });

    expect(mockPurchasePackage).toHaveBeenCalledWith('$rc_monthly');
  });

  it('mostra o preço real da loja (product.priceString) quando o pacote existe, sem o hint de economia mock', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { getByText, queryByText } = await render(<PaywallScreen />);

    expect(getByText('R$ 21,90')).toBeTruthy();
    expect(getByText('R$ 129,90')).toBeTruthy();
    expect(queryByText(/economize/)).toBeNull();
  });

  it('quando a compra falha de verdade (não cancelamento), mostra erro honesto e não navega — usuário não fica sem saber se foi cobrado (Sherlock #180, achado #2)', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    mockPurchasePackage.mockRejectedValueOnce(new Error('card_declined'));
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-subscribe'));
    });

    expect(getByTestId('paywall-purchase-error')).toBeTruthy();
    expect(mockRouterReplace).not.toHaveBeenCalled();
    expect(getByTestId('paywall-subscribe').props.accessibilityState.disabled).toBe(false);
  });

  it('cancelamento do usuário (purchasePackage resolve false) não mostra erro nenhum — fluxo normal', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    mockPurchasePackage.mockResolvedValueOnce(false);
    const { getByTestId, queryByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-subscribe'));
    });

    expect(queryByTestId('paywall-purchase-error')).toBeNull();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('fecha o paywall pela pilha quando o entitlement Pro fica ativo (compra ou restore, mesmo caminho)', async () => {
    const { rerender } = await render(<PaywallScreen />);

    mockBillingState.isPro = true;
    await act(async () => {
      rerender(<PaywallScreen />);
    });

    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
  });

  it('chama restorePurchases ao tocar em "Restaurar compras" (Apple 3.1.1)', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-restore'));
    });

    expect(mockRestorePurchases).toHaveBeenCalled();
  });

  it('quando restorePurchases falha, mostra erro honesto (Sherlock #180, achado #2)', async () => {
    mockRestorePurchases.mockRejectedValueOnce(new Error('network_error'));
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-restore'));
    });

    expect(getByTestId('paywall-restore-error')).toBeTruthy();
  });

  it('expõe o link de termos e privacidade — não mais o placeholder de consentimento de dados (Sherlock #180, achado #4)', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    expect(getByTestId('paywall-terms')).toBeTruthy();
  });
});

describe('PaywallScreen (#370/#502, a saída delega em vez de decidir)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterReplace.mockClear();
    mockRouterBack.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockSearchParams.source = undefined;
    mockBillingState.isPro = false;
    mockBillingState.loading = false;
    mockBillingState.offerings = null;
    useOnboardingStore.getState().reset();
  });

  it('com pilha: o ✕ volta de onde veio, e não navega para tela nenhuma por conta própria', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-dismiss'));
    });

    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('sem pilha (deep link em cold start): delega ao portão, nunca a um destino escolhido aqui', async () => {
    mockCanGoBack.mockReturnValue(false);
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-dismiss-link'));
    });

    expect(mockRouterReplace).toHaveBeenCalledWith('/');
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('sem pilha, a ÚNICA navegação é o portão — nunca as duas aterrissagens antigas em /pet-profile', async () => {
    mockCanGoBack.mockReturnValue(false);
    const { getByTestId } = await render(<PaywallScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-dismiss'));
    });

    expect(mockRouterReplace).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
  });
});

describe('PaywallScreen (#42, M26 — auditoria anti-dark-pattern)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterReplace.mockClear();
    mockBillingState.isPro = false;
    mockBillingState.loading = false;
    mockBillingState.offerings = null;
    mockRouterBack.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockSearchParams.source = undefined;
    useOnboardingStore.getState().reset();
  });

  it('explica renovação automática e onde cancelar — não só "cancele quando quiser" genérico', async () => {
    const { getByText } = await render(<PaywallScreen />);

    expect(
      getByText('Renovação automática. Cancele quando quiser nas configurações da loja (App Store/Play Store).'),
    ).toBeTruthy();
  });

  it('mantém preço e periodicidade de ambos os planos visíveis desde o mount, antes de qualquer clique', async () => {
    const { getByText } = await render(<PaywallScreen />);

    expect(getByText('Mensal')).toBeTruthy();
    expect(getByText('R$ 19,90/mês')).toBeTruthy();
    expect(getByText('Anual')).toBeTruthy();
    expect(getByText('R$ 119,90/ano')).toBeTruthy();
  });

  it('rodapé (restore/termos/cancelamento) vive DENTRO do ScrollView — não só o miolo — senão continua preso fora da viewport (Sherlock, review #202)', async () => {
    const { toJSON } = await render(<PaywallScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView).toBeTruthy();
    expect(containsTestId(scrollView!.children, 'paywall-subscribe')).toBe(true);
    expect(containsTestId(scrollView!.children, 'paywall-dismiss-link')).toBe(true);
    expect(containsTestId(scrollView!.children, 'paywall-restore')).toBe(true);
    expect(containsTestId(scrollView!.children, 'paywall-terms')).toBe(true);
  });

  it('"Agora não" tem o mesmo tamanho de toque do CTA de assinar — dismiss não é um alvo minúsculo escondido', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    const subscribeStyle = getByTestId('paywall-subscribe').props.className as string;
    const dismissStyle = getByTestId('paywall-dismiss-link').props.className as string;

    expect(dismissStyle).toContain('h-12');
    expect(subscribeStyle).toContain('h-12');
  });
});

describe('PaywallScreen (spec-05, preview de Arquétipos e CTA contextual)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterReplace.mockClear();
    mockRouterBack.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockSearchParams.source = undefined;
    mockPurchasePackage.mockClear();
    mockBillingState.isPro = false;
    mockBillingState.loading = false;
    mockBillingState.offerings = null;
    useOnboardingStore.getState().reset();
  });

  it('a faixa de preview tem 3 Arquétipos em estados diferentes, e nenhuma imagem do pet do tutor', async () => {
    const { getByTestId } = await render(<PaywallScreen />);

    expect(getByTestId('paywall-preview')).toBeTruthy();
    expect(getByTestId('paywall-preview-happy')).toBeTruthy();
    expect(getByTestId('paywall-preview-celebrating')).toBeTruthy();
    expect(getByTestId('paywall-preview-resting')).toBeTruthy();
  });

  it('o CTA nomeia o plano selecionado, e muda com a seleção', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { getByTestId, getByText } = await render(<PaywallScreen />);

    expect(getByText('Assinar Anual')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId('paywall-plan-monthly'));
    });

    expect(getByText('Assinar Mensal')).toBeTruthy();
  });

  it('o cartão selecionado é o Anual desde o mount, e o check acompanha a seleção', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { getByTestId, queryByTestId } = await render(<PaywallScreen />);

    expect(getByTestId('paywall-plan-annual').props.accessibilityState.selected).toBe(true);
    expect(getByTestId('paywall-plan-monthly').props.accessibilityState.selected).toBe(false);

    await act(async () => {
      fireEvent.press(getByTestId('paywall-plan-monthly'));
    });

    expect(getByTestId('paywall-plan-monthly').props.accessibilityState.selected).toBe(true);
    expect(queryByTestId('paywall-plan-annual-check')).toBeNull();
  });

  it('sem offerings, a nota honesta acompanha o botão "Em breve"', async () => {
    const { getByTestId, getByText } = await render(<PaywallScreen />);

    expect(getByText('Em breve')).toBeTruthy();
    expect(getByTestId('paywall-coming-soon-note')).toBeTruthy();
  });

  it('com a loja ativa, a nota de "em breve" some', async () => {
    mockBillingState.offerings = REAL_OFFERINGS;
    const { queryByTestId } = await render(<PaywallScreen />);

    expect(queryByTestId('paywall-coming-soon-note')).toBeNull();
  });
});
