jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

const mockProfileQuery: { data: unknown; isLoading: boolean; error: unknown } = {
  data: null,
  isLoading: false,
  error: null,
};
const mockCreateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
const mockUpdateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfileQuery,
  useCreatePetProfile: () => mockCreateMutation,
  useUpdatePetProfile: () => mockUpdateMutation,
}));

const mockWeightsQuery: { data: unknown } = { data: [] };
jest.mock('@/hooks/queries/useWeights', () => ({
  useWeights: () => mockWeightsQuery,
}));

const mockBillingState = { isPro: false };
jest.mock('@/billing/BillingProvider', () => ({
  useBilling: () => mockBillingState,
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { PetProfileScreen } from './index';

function findNode(tree: unknown, type: string): { props: Record<string, unknown> } | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as {
      type?: string;
      children?: unknown;
      props?: Record<string, unknown>;
    };
    if (candidate.type === type) return candidate as { props: Record<string, unknown> };
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
}

function findAllNodes(tree: unknown, type: string): { props: Record<string, unknown> }[] {
  const nodes = Array.isArray(tree) ? tree : [tree];
  const found: { props: Record<string, unknown> }[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as {
      type?: string;
      children?: unknown;
      props?: Record<string, unknown>;
    };
    if (candidate.type === type) found.push(candidate as { props: Record<string, unknown> });
    if (candidate.children) found.push(...findAllNodes(candidate.children, type));
  }
  return found;
}

describe('PetProfileScreen (#185, crash de loop infinito no seletor Zustand)', () => {
  beforeEach(() => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    mockCreateMutation.mutateAsync.mockClear();
    mockUpdateMutation.mutateAsync.mockClear();
    useOnboardingStore.getState().reset();
  });

  it('monta sem loop de render — regressão do "Maximum update depth exceeded"/"getSnapshot should be cached" (#185)', async () => {
    await act(async () => {
      render(<PetProfileScreen />);
    });
  });

});

describe('PetProfileScreen (#186, header nativo headerLargeTitle)', () => {
  it('ScrollView usa contentInsetAdjustmentBehavior="automatic" — mesmo padrão de vaccinations/weights/medications', async () => {
    const { toJSON } = await render(<PetProfileScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
  });
});

describe('PetProfileScreen (#228, cartão de identidade RG/carteirinha)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockWeightsQuery.data = [{ id: 'w-1', weightKg: 28, measuredAt: '2026-06-01', notes: null }];
  });

  it('mostra idade calculada, peso mais recente e porte — nunca a data crua em ISO', async () => {
    const { getByText, queryByText } = await render(<PetProfileScreen />);

    expect(getByText('3 anos')).toBeTruthy();
    expect(getByText('28 kg')).toBeTruthy();
    expect(getByText('Grande')).toBeTruthy();
    expect(queryByText('2023-01-01')).toBeNull();
  });

  it('um único botão na tela (RG e cards do pet); o resto é linha de lista com chevron', async () => {
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-share-cards').props.accessibilityRole).toBe('button');
    expect(getByTestId('pet-profile-share-cards').props.className).not.toContain('bg-secondary');

    for (const row of [
      'pet-profile-edit',
      'pet-profile-settings',
      'pet-profile-health-export',
      'pet-profile-new-cartoon',
    ]) {
      expect(queryByTestId(`${row}-chevron`)).toBeTruthy();
      expect(getByTestId(row).props.className).not.toContain('bg-primary');
      expect(getByTestId(row).props.className).not.toContain('bg-secondary');
    }
  });
});

describe('PetProfileScreen (#369, CTA de gerar novo cartoon)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockWeightsQuery.data = [];
    (router.push as jest.Mock).mockClear();
    useSheetReturnStore.setState({ newCartoonAction: null });
  });

  it('o CTA existe junto do cartoon, e é secundário (não rouba o RG do #228)', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-new-cartoon')).toBeTruthy();
    expect(getByTestId('pet-profile-new-cartoon').props.className).not.toContain('bg-primary');
  });

  it('o CTA empilha a rota `/new-cartoon` com o petName, sem sheet embutido', async () => {
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-new-cartoon'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/new-cartoon',
      params: { petName: 'Thor' },
    });
    expect(queryByTestId('new-cartoon-reason')).toBeNull();
  });

  it('ao voltar da rota com um motivo, empilha a captura com o petId e consome o sinal', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeNewCartoon({ tags: ['cor-errada'] });
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { petId: 'pet-1' },
    });
    expect(useSheetReturnStore.getState().newCartoonAction).toBeNull();
    expect(getByTestId('pet-profile-view')).toBeTruthy();
  });

  it('seguir sem tag nenhuma continua levando à captura', async () => {
    await render(<PetProfileScreen />);
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeNewCartoon({ tags: [] });
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { petId: 'pet-1' },
    });
  });

  it('sem motivo confirmado (voltou pelo gesto nativo) não empilha a captura sozinha', async () => {
    await render(<PetProfileScreen />);

    expect(router.push).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/capture' }));
  });
});


describe('PetProfileScreen (#404 regra 1, o perfil voltou a ser só o documento do pet)', () => {
  beforeEach(() => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    (router.push as jest.Mock).mockClear();
    useOnboardingStore.getState().reset();
  });

  it('nem depois de tocar em "Criar perfil" a tela mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-empty-cta'));
    });

    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    expect(screen.queryByTestId('pet-profile-name-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-save')).toBeNull();
    expect(screen.queryByTestId('pet-profile-cancel')).toBeNull();
    expect(findAllNodes(screen.toJSON(), 'TextInput')).toHaveLength(0);
  });

  it('"Criar perfil" empurra a rota do cadastro, sem param nenhum', async () => {
    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-empty-cta'));
    });

    expect(router.push).toHaveBeenCalledWith('/pet-profile-form');
  });

  it('o ramo de carga e o de conteúdo montam o mesmo shell de tela', async () => {
    mockProfileQuery.isLoading = true;
    const screen = await render(<PetProfileScreen />);

    expect(screen.getByTestId('pet-profile-screen')).toBeTruthy();
    expect(screen.getByTestId('pet-profile-loading')).toBeTruthy();

    mockProfileQuery.isLoading = false;
    await act(async () => {
      screen.rerender(<PetProfileScreen />);
    });

    expect(screen.getByTestId('pet-profile-screen')).toBeTruthy();
    expect(screen.queryByTestId('pet-profile-loading')).toBeNull();
  });

  it('nem depois de tocar em "Editar perfil": a mesma rota, e o documento do pet continua na tela', async () => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-edit'));
    });

    expect(router.push).toHaveBeenCalledWith('/pet-profile-form');
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    expect(screen.getByTestId('pet-profile-view')).toBeTruthy();
    expect(screen.getByTestId('pet-profile-new-cartoon')).toBeTruthy();
  });
});

describe('PetProfileScreen (#502, a linha Nino Pro é o endereço permanente do paywall)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    mockBillingState.isPro = false;
    (router.push as jest.Mock).mockClear();
  });

  it('grátis: a linha abre o paywall, e o param diz de qual porta o tutor veio', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-pro'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/paywall',
      params: { source: 'pet_profile' },
    });
  });

  it('pro: a linha vira informação, não convite (sem toque, sem chevron, sem push)', async () => {
    mockBillingState.isPro = true;
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-pro')).toBeTruthy();
    expect(queryByTestId('pet-profile-pro-chevron')).toBeNull();

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-pro'));
    });

    expect(router.push).not.toHaveBeenCalled();
  });

  it('existe UMA linha de Pro na tela, não um upsell por cartão', async () => {
    const { getAllByText } = await render(<PetProfileScreen />);

    expect(getAllByText('Nino Pro')).toHaveLength(1);
  });
});
