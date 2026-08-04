// Fixa o idioma: o fallback do nome é copy, e o teste afirma o texto em pt.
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

// O seed agora resolve o nome de fallback por `t()` (#341), então o i18n real precisa estar de
// pé: um mock de tradução devolveria a CHAVE e o teste do fallback provaria nada.
import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { useSeedPetFromOnboarding } from './useOnboarding';

// A espécie só existe no store como derivada da identidade da vision — não há setter próprio
// (ver o docblock de `species` no store). Este helper é o único jeito de semeá-la em teste, o
// que é de propósito: teste que escreve por um caminho que produção não tem prova pouco.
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

  // A ESPÉCIE é o único requisito duro, e as duas linhas dizem que a falta do NOME não é motivo
  // de recusa nem quando as duas faltam juntas (o cenário mais provável: pulou o nome E a vision
  // devolveu `identity: null`). Sai `missing_species` porque foi a espécie que faltou; o nome
  // sozinho nunca produz recusa (ver o bloco do caminho feliz).
  it.each([
    { species: null, name: 'Frajola', code: 'missing_species' },
    { species: null, name: '   ', code: 'missing_species' },
  ])('rejeita sem fingir sucesso quando falta $code', async ({ species, name, code }) => {
    // A espécie entra pela identidade, que é o único jeito de ela entrar em produção.
    if (species) useOnboardingStore.getState().setVisionIdentity(identity(species));
    useOnboardingStore.getState().setPetName(name);
    const { result } = await renderHook(() => useSeedPetFromOnboarding());

    await expect(result.current.seed()).rejects.toMatchObject({ code });
    expect(mockRefetch).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  // #341: o outro lado da moeda dos testes acima. Eles provam que o seed NÃO finge sucesso; sem
  // um teste do caminho feliz, `missing_species` para sempre também passaria — e foi exatamente
  // esse o buraco: depois que a #337 removeu os steps mortos do onboarding, nada em produção
  // escrevia a espécie, o seed sempre estourava, e nenhum teste reclamou.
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
      // O stub da API entrega exatamente esta forma (contrato §9): `species` + `confidence`,
      // todo o resto nulo. Se o seed dependesse de qualquer campo opcional, quebraria aqui.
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

    // Revisão do PR #427 (#341): o nome NÃO é requisito. Antes, pular o nome fazia o seed
    // estourar `missing_name`, nenhum pet era criado, e quem pulou terminava o funil com conta e
    // cartoon mas sem pet — furando o critério de aceite da própria issue ("após o signup o pet
    // é criado de fato") e contradizendo "pular é caminho de primeira classe". O pet nasce com o
    // mesmo fallback que o resto da copy já usa, e a entrevista do Nino pergunta o nome depois.
    it('pulou o nome: o pet é criado do mesmo jeito, com o nome de fallback', async () => {
      useOnboardingStore.getState().setVisionIdentity(identity('dog'));
      useOnboardingStore.getState().setPetName('   ');
      const { result } = await renderHook(() => useSeedPetFromOnboarding());

      await expect(result.current.seed()).resolves.toBeUndefined();

      // `seu pet` é `common.petFallbackName`, a mesma convenção que a copy do funil já usa. O
      // que NÃO pode acontecer é o pet nascer com nome vazio: o contrato recusa (`min(1)`) e a
      // UI renderizaria um buraco onde deveria estar o nome.
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'seu pet', species: 'dog' }),
      );
      // E nunca o nome cru vazio: `createPetProfileSchema.name` é `min(1)`, então um `''` aqui
      // viraria 400 no pico do funil, e a UI renderizaria um buraco onde vai o nome.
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
