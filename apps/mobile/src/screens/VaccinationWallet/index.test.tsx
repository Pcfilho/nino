jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
}));

const mockProfile: {
  data?: { name: string; species?: 'dog' | 'cat'; avatarUri: null };
  isLoading: boolean;
} = {
  data: { name: 'Bento', species: 'dog', avatarUri: null },
  isLoading: false,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({ usePetProfileById: () => mockProfile }));

const mockList = { data: [] as unknown[], isLoading: false, isOfflineFallback: false, error: null };
const defaultMockCoreData: {
  items: {
    key: string;
    status: string;
    latestImmunization: unknown;
  }[];
} = {
  items: [
    { key: 'dog_polyvalent', status: 'not_registered', latestImmunization: null },
    { key: 'rabies', status: 'not_registered', latestImmunization: null },
  ],
};
const mockCore = { data: { ...defaultMockCoreData }, isLoading: false, error: null };
const mockMutation = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useImmunizations', () => ({
  useImmunizations: () => mockList,
  useCoreVaccinationWallet: () => mockCore,
  useCreateImmunization: () => mockMutation,
  useUpdateImmunization: () => mockMutation,
  useDeleteImmunization: () => mockMutation,
}));

jest.mock('@/components/ui/NinoMascot', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    NinoMascot: ({ pose }: { pose: string }) =>
      React.createElement(View, { testID: `nino-mascot-${pose}` }),
  };
});

import { fireEvent, render } from '@testing-library/react-native';

import '@/i18n';
import { VaccinationWalletScreen } from './index';

function countNodes(tree: unknown, type: string): number {
  const nodes = Array.isArray(tree) ? tree : [tree];
  let total = 0;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown };
    if (candidate.type === type) total += 1;
    if (candidate.children) total += countNodes(candidate.children, type);
  }
  return total;
}

function resetMocks() {
  mockPush.mockClear();
  mockProfile.data = { name: 'Bento', species: 'dog', avatarUri: null };
  mockProfile.isLoading = false;
  mockList.data = [];
  mockCore.data = { ...defaultMockCoreData };
}

describe('VaccinationWalletScreen — documento WSAVA pré-preenchido (#266)', () => {
  beforeEach(resetMocks);

  it('mostra o núcleo canino, Nino guiando e nenhuma pílula laranja', async () => {
    const { getByText, getAllByText, getByTestId, queryByTestId } = await render(
      <VaccinationWalletScreen />
    );

    expect(getByText('Polivalente (núcleo CDV/CAV/CPV-2)')).toBeTruthy();
    expect(getByText('Antirrábica')).toBeTruthy();
    expect(getAllByText('Não registrada')).toHaveLength(2);
    expect(getByTestId('vaccination-wallet-guide')).toBeTruthy();
    expect(getByTestId('nino-mascot-guiando', { includeHiddenElements: true })).toBeTruthy();
    expect(getByText('O que significa núcleo?')).toBeTruthy();
    expect(getByText('Referência: WSAVA VGG 2024')).toBeTruthy();
    expect(queryByTestId('vaccination-wallet-empty')).toBeNull();
    expect(queryByTestId('vaccination-add')).toBeNull();
  });

  it('não duplica registro core com nome livre como extra', async () => {
    const coreRecord = {
      id: 'immunization-rabies-1',
      coreVaccineKey: 'rabies',
      name: 'Nome livre do registro',
      kind: 'vaccine',
      product: null,
      administeredAt: '2026-07-22',
      nextDueAt: null,
      reminderDaysBefore: 7,
      notes: null,
      status: 'up_to_date',
      petId: 'pet-1',
      createdAt: '2026-07-01T00:00:00Z',
      updatedAt: '2026-07-01T00:00:00Z',
    };
    mockCore.data = {
      items: [{ key: 'rabies', status: 'up_to_date', latestImmunization: coreRecord }],
    };
    mockList.data = [coreRecord];

    const { getByText, queryByTestId } = await render(<VaccinationWalletScreen />);

    expect(queryByTestId('vaccination-card-immunization-rabies-1')).toBeNull();
    expect(getByText('Antirrábica')).toBeTruthy();
    expect(getByText(/Registrada em/)).toBeTruthy();
  });

  it('reserva o empty state para espécie desconhecida e leva ao cadastro', async () => {
    mockProfile.data = { name: 'Bento', avatarUri: null };
    const { getByTestId, queryByTestId } = await render(<VaccinationWalletScreen />);

    expect(getByTestId('vaccination-wallet-empty')).toBeTruthy();
    expect(queryByTestId('vaccination-wallet-guide')).toBeNull();
    await fireEvent.press(getByTestId('vaccination-wallet-empty-cta'));
    expect(mockPush).toHaveBeenCalledWith('/pet-profile');
  });
});

describe('VaccinationWalletScreen (#404 regra 1, a lista voltou a ser só lista)', () => {
  beforeEach(resetMocks);

  it('nem depois de tocar na linha do núcleo a lista mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<VaccinationWalletScreen />);

    await fireEvent.press(screen.getByTestId('vaccination-core-dog-polyvalent'));

    expect(screen.queryByTestId('vaccination-form')).toBeNull();
    expect(screen.queryByTestId('vaccination-name-input')).toBeNull();
    expect(screen.queryByTestId('vaccination-save')).toBeNull();
    expect(screen.queryByTestId('vaccination-cancel')).toBeNull();
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
  });

  it('nem depois de tocar em "adicionar outra vacina": o mesmo vale pela segunda afordância', async () => {
    const screen = await render(<VaccinationWalletScreen />);

    await fireEvent.press(screen.getByTestId('vaccination-add-other'));

    expect(screen.queryByTestId('vaccination-form')).toBeNull();
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/immunization',
      params: { petId: 'pet-1' },
    });
  });

  it('linha do núcleo SEM registro empurra a rota com a chave do núcleo, e sem `id`', async () => {
    const screen = await render(<VaccinationWalletScreen />);

    await fireEvent.press(screen.getByTestId('vaccination-core-dog-polyvalent'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/immunization',
      params: { petId: 'pet-1', coreVaccineKey: 'dog_polyvalent' },
    });
  });

  it('linha do núcleo COM registro empurra a mesma rota só com o `id` — o registro não viaja serializado', async () => {
    const coreRecord = {
      id: 'immunization-rabies-1',
      coreVaccineKey: 'rabies',
      name: 'Nome livre do registro',
      administeredAt: '2026-07-22',
    };
    mockCore.data = {
      items: [{ key: 'rabies', status: 'up_to_date', latestImmunization: coreRecord }],
    };
    mockList.data = [coreRecord];

    const screen = await render(<VaccinationWalletScreen />);
    await fireEvent.press(screen.getByTestId('vaccination-core-rabies'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/immunization',
      params: { petId: 'pet-1', id: 'immunization-rabies-1' },
    });
  });

  it('vacina extra (fora do núcleo) empurra a rota com o `id` dela', async () => {
    mockList.data = [
      {
        id: 'immunization-extra-1',
        coreVaccineKey: null,
        name: 'Giardia',
        administeredAt: '2026-05-02',
        status: 'up_to_date',
      },
    ];

    const screen = await render(<VaccinationWalletScreen />);
    await fireEvent.press(screen.getByTestId('vaccination-card-immunization-extra-1'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/immunization',
      params: { petId: 'pet-1', id: 'immunization-extra-1' },
    });
  });
});
