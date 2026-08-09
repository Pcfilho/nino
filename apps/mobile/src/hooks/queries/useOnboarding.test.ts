jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { renderHook } from '@testing-library/react-native';

const mockAuthState: { user: { id: string } | null } = { user: { id: 'user-1' } };
const mockRefetch = jest.fn(async () => ({ data: null }));
const mockCreate = jest.fn(async () => undefined);

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mockAuthState.user }),
}));

jest.mock('./usePetProfile', () => ({
  usePetProfile: () => ({ data: null, refetch: mockRefetch }),
  useCreatePetProfile: () => ({ isPending: false, mutateAsync: mockCreate }),
}));

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { useSeedPetFromOnboarding } from './useOnboarding';

function identity(species: 'dog' | 'cat') {
  return {
    species,
    breedGuess: null,
    baseColor: null,
    coatLength: null,
    earType: null,
    faceShape: null,
    confidence: 1,
  };
}

describe('useSeedPetFromOnboarding', () => {
  beforeEach(() => {
    mockAuthState.user = { id: 'user-1' };
    mockRefetch.mockClear();
    mockCreate.mockClear();
    useOnboardingStore.getState().reset();
  });

  it.each([
    { species: null, name: 'Frajola', code: 'missing_species' },
    { species: null, name: '   ', code: 'missing_species' },
  ])('rejeita sem fingir sucesso quando falta $code', async ({ species, name, code }) => {
    if (species) useOnboardingStore.getState().setVisionIdentity(identity(species));
    useOnboardingStore.getState().setPetName(name);
    const { result } = await renderHook(() => useSeedPetFromOnboarding());

    await expect(result.current.seed()).rejects.toMatchObject({ code });
    expect(mockRefetch).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  describe('caminho feliz: o pet é criado de fato', () => {
    it('cria o pet com nome digitado e espécie vinda da vision, sem perguntar a espécie', async () => {
      useOnboardingStore.getState().setVisionIdentity({
        species: 'dog',
        breedGuess: 'vira-lata caramelo',
        baseColor: 'caramelo',
        coatLength: 'short',
        earType: 'floppy',
        faceShape: 'round',
        confidence: 0.91,
      });
      useOnboardingStore.getState().setPetName('  Bidu  ');
      const { result } = await renderHook(() => useSeedPetFromOnboarding());

      await expect(result.current.seed()).resolves.toBeUndefined();

      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bidu', species: 'dog' }));
    });

    it('a identidade mais pobre que a API pode devolver já basta pra criar o pet', async () => {
      useOnboardingStore.getState().setVisionIdentity({
        species: 'cat',
        breedGuess: null,
        baseColor: null,
        coatLength: null,
        earType: null,
        faceShape: null,
        confidence: 1,
      });
      useOnboardingStore.getState().setPetName('Frajola');
      const { result } = await renderHook(() => useSeedPetFromOnboarding());

      await expect(result.current.seed()).resolves.toBeUndefined();

      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Frajola', species: 'cat' }));
    });

    it('pulou o nome: o pet é criado do mesmo jeito, com o nome de fallback', async () => {
      useOnboardingStore.getState().setVisionIdentity(identity('dog'));
      useOnboardingStore.getState().setPetName('   ');
      const { result } = await renderHook(() => useSeedPetFromOnboarding());

      await expect(result.current.seed()).resolves.toBeUndefined();

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'seu pet', species: 'dog' }),
      );
      expect(mockCreate).not.toHaveBeenCalledWith(expect.objectContaining({ name: '' }));
    });

    it('sem identidade nenhuma continua recusando: espécie chutada seria pet inventado', async () => {
      useOnboardingStore.getState().setPetName('Bidu');
      const { result } = await renderHook(() => useSeedPetFromOnboarding());

      await expect(result.current.seed()).rejects.toMatchObject({ code: 'missing_species' });
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });
});
