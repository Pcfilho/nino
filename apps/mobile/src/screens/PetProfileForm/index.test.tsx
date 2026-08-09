jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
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

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { PET_BASE_COLOR_MAX_LENGTH, PET_BREED_MAX_LENGTH, PET_NAME_MAX_LENGTH } from '@nino/shared';
import { router } from 'expo-router';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { PetProfileFormScreen } from './index';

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

const savedProfile = {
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
  photoUri: 'https://cdn.nino.pet/pets/pet-1/photo.jpg',
  avatarUri: 'https://cdn.nino.pet/jobs/job-1/portrait.png',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function reset() {
  mockProfileQuery.data = null;
  mockProfileQuery.isLoading = false;
  mockProfileQuery.error = null;
  mockCreateMutation.mutateAsync.mockClear();
  mockUpdateMutation.mutateAsync.mockClear();
  (router.back as jest.Mock).mockClear();
  (router.push as jest.Mock).mockClear();
  useOnboardingStore.getState().reset();
}

describe('PetProfileFormScreen (#404 regra 1, o cadastro do pet em rota própria)', () => {
  beforeEach(reset);

  it('sem perfil no cache, salva um pet novo e volta pela pilha (nenhum caminho de volta a construir)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockCreateMutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bidu' })
    );
    expect(mockUpdateMutation.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('com perfil no cache, os campos nascem semeados dele e salvar chama update', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Thor');
    expect(screen.getByTestId('pet-profile-breed-input').props.value).toBe('Golden Retriever');
    expect(screen.getByTestId('pet-profile-species-dog').props.accessibilityState.selected).toBe(
      true
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockUpdateMutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'pet-1' })
    );
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('enquanto o perfil não chegou, o formulário NÃO monta: o modo depende do cache', async () => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = true;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    expect(screen.queryByTestId('pet-profile-name-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-save')).toBeNull();
  });

  it('erro ao carregar o perfil mostra erro de sistema (destructive), não um formulário de criação', async () => {
    mockProfileQuery.error = new Error('rede');

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-form-error').props.className).toContain('destructive');
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
  });

  it('semeia a criação com nome/espécie do onboarding, e sem loop de render (#185)', async () => {
    useOnboardingStore.getState().setPetName('Frajola');
    useOnboardingStore.getState().setVisionIdentity({
      species: 'cat',
      breedGuess: null,
      baseColor: null,
      coatLength: null,
      earType: null,
      faceShape: null,
      confidence: 1,
    });

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Frajola');
    expect(screen.getByTestId('pet-profile-species-cat').props.accessibilityState.selected).toBe(
      true
    );
  });

  it('editar não semeia do onboarding: o pet salvo ganha do funil', async () => {
    useOnboardingStore.getState().setPetName('Frajola');
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Thor');
  });

  it('a rota é só o formulário: nada do documento do pet veio junto', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.queryByTestId('pet-profile-view')).toBeNull();
    expect(screen.queryByTestId('pet-profile-new-cartoon')).toBeNull();
    expect(screen.queryByTestId('pet-profile-share-cards')).toBeNull();
    expect(screen.queryByTestId('pet-profile-edit')).toBeNull();
    expect(screen.queryByTestId('pet-profile-cancel')).toBeNull();
  });
});

describe('PetProfileFormScreen (#404, formulário canônico)', () => {
  beforeEach(reset);

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const scroll = within(screen.getByTestId('pet-profile-form-scroll'));
    expect(scroll.getByTestId('pet-profile-form')).toBeTruthy();
    expect(scroll.queryByTestId('pet-profile-save')).toBeNull();
    expect(screen.getByTestId('pet-profile-save')).toBeTruthy();
  });

  it('regra 6 — nome usa teclado com autoCapitalize "words", e o maxLength vem do schema Zod (@nino/shared)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.autoCapitalize).toBe('words');
    expect(screen.getByTestId('pet-profile-name-input').props.maxLength).toBe(PET_NAME_MAX_LENGTH);
    expect(screen.getByTestId('pet-profile-breed-input').props.maxLength).toBe(PET_BREED_MAX_LENGTH);
    expect(screen.getByTestId('pet-profile-color-input').props.maxLength).toBe(
      PET_BASE_COLOR_MAX_LENGTH
    );
  });

  it('regra 7 — raça longa demais mostra erro inline no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent.changeText(
      screen.getByTestId('pet-profile-breed-input'),
      'a'.repeat(PET_BREED_MAX_LENGTH + 1)
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    const fieldError = screen.getByTestId('pet-profile-breed-input-error');
    expect(fieldError.props.children).toBe('A raça não pode passar de 120 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent.changeText(
      screen.getByTestId('pet-profile-breed-input'),
      'a'.repeat(PET_BREED_MAX_LENGTH + 1)
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });
    expect(screen.getByTestId('pet-profile-breed-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('pet-profile-breed-input'), 'Vira-lata');
    expect(screen.queryByTestId('pet-profile-breed-input-error')).toBeNull();
  });

  it('regra 7 — idade aproximada fora da faixa mostra erro no pêssego junto do campo visível, e NÃO salva', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent(screen.getByTestId('pet-profile-estimated-toggle'), 'valueChange', true);
    await fireEvent.changeText(screen.getByTestId('pet-profile-age-input'), '200');

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    const fieldError = screen.getByTestId('pet-profile-age-input-error');
    expect(fieldError.props.children).toBe('Digite uma idade entre 0 e 50 anos.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
  });


  it('#575 — nenhum campo do formulário abre teclado de URL', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const inputs = findAllNodes(screen.toJSON(), 'TextInput');
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.map((input) => input.props.keyboardType)).not.toContain('url');
  });

  it('#575 — o avatar não é digitável: no lugar do campo, a tela diz de onde ele vem', async () => {
    const screen = await render(<PetProfileFormScreen />);

    expect(screen.queryByTestId('pet-profile-avatar-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-photo-input')).toBeNull();
    expect(screen.getByTestId('pet-profile-avatar-note')).toBeTruthy();
  });

  it('#575 — salvar o formulário preserva o avatar e a foto já guardados', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockUpdateMutation.mutateAsync).toHaveBeenCalledWith({
      id: 'pet-1',
      input: expect.objectContaining({
        avatarUri: 'https://cdn.nino.pet/jobs/job-1/portrait.png',
        photoUri: 'https://cdn.nino.pet/pets/pet-1/photo.jpg',
      }),
    });
  });

  it('#573 — o "?" ao lado de "Porte" abre a rota de referência com a espécie do formulário', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-species-cat'));
    });
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-size-help'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/size-reference',
      params: { species: 'cat' },
    });
  });

  it('regra 2 — data de nascimento continua TextInput livre (decisão já tomada, não redecidir)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const birthdateInput = screen.getByTestId('pet-profile-birthdate-input');
    expect(birthdateInput.type).toBe('TextInput');

    await fireEvent.changeText(birthdateInput, '2020-01-01');
    await fireEvent.changeText(birthdateInput, '');
    expect(screen.getByTestId('pet-profile-birthdate-input').props.value).toBe('');
  });
});
