jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// ============================================================================================
// Conversão do `SharePickerSheet` (componente in-screen, prop `visible`) para a rota nativa
// `formSheet` `/pet-share-format` (#508 — mesma razão do `/share-format`/`/another-cartoon`).
//
// A armadilha desta tela: `PetShareCard` é capturado por `react-native-view-shot`, e quem segura
// os refs é ESTA tela (`PetShareScreen`), pré-renderizados fora da tela para os DOIS templates —
// não o sheet. A escolha completa (template + formato) volta de `/pet-share-format` via
// `useSheetReturnStore.petShareChoice`, consumida no FOCO (mesmo mecanismo do `/another-cartoon`,
// #347). A CERCA que importa de verdade não é só "abriu a rota" — é "a escolha voltou e o
// compartilhamento aconteceu com o TEMPLATE certo", porque um bug aqui não quebraria nenhum
// teste de UI: a tela continuaria parecendo funcionar, só compartilharia o card errado.
// ============================================================================================

const mockRouterBack = jest.fn();
const mockRouterPush = jest.fn();
const mockSetOptions = jest.fn();
const mockSearchParams: { petId?: string } = { petId: 'pet-1' };
jest.mock('expo-router', () => ({
  router: {
    back: (...args: unknown[]) => mockRouterBack(...args),
    push: (...args: unknown[]) => mockRouterPush(...args),
  },
  // #502: `Stack` NÃO é exportado por este mock de propósito. A tela declarava `<Stack.Screen>`
  // três vezes (uma por ramo de render) e agora não declara nenhuma: `headerShown` voltou pro
  // `_layout` (regra derivada 3) e só o TÍTULO sai daqui, por `navigation.setOptions()`. Se
  // alguém reintroduzir o `<Stack.Screen>`, o mock não tem o que devolver e o teste quebra.
  useNavigation: () => ({ setOptions: mockSetOptions }),
  useLocalSearchParams: () => mockSearchParams,
  // `useFocusEffect` real exige um navegador montado. O stub roda o efeito como um useEffect —
  // comportamento igual ao de `AnonHome/index.test.tsx` para o mesmo mecanismo.
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));

// `today` garante `birthdayToday === true` sem depender da data real de execução do teste.
const today = new Date();
const TODAY_BIRTHDATE = `2000-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
  today.getDate(),
).padStart(2, '0')}`;

const PET = {
  id: 'pet-1',
  name: 'Nina',
  species: 'dog',
  sizeCategory: 'small',
  breed: 'SRD',
  baseColor: 'caramelo',
  birthdate: TODAY_BIRTHDATE,
  birthdateIsEstimated: false,
  sex: 'f',
  neutered: true,
  photoUri: null,
  avatarUri: 'https://example.com/nina.png',
  createdAt: '2026-07-20T00:00:00.000Z',
  updatedAt: '2026-07-20T00:00:00.000Z',
};

const mockUsePetProfileById = jest.fn((..._args: unknown[]) => ({ isLoading: false, data: PET }));
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: (...args: unknown[]) => mockUsePetProfileById(...args),
}));

const mockIsAvailableAsync = jest.fn(async (..._args: unknown[]) => true);
const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

// Mocka o card real por um placeholder cujo testID entrega o par (template, format) recebido —
// é assim que o teste prova QUAL ref foi capturado sem depender de introspecção da árvore nativa
// do `ShareCard` (que usa o mesmo testID "share-card" para os quatro cards pré-renderizados).
jest.mock('./components', () => {
  const { forwardRef } = require('react');
  const { View } = require('react-native');
  return {
    PetShareCard: forwardRef(function MockPetShareCard(props: { template: string; format: string }, ref: unknown) {
      return <View ref={ref as never} testID={`pet-share-card-${props.template}-${props.format}`} />;
    }),
  };
});

const capturedRefTestIDs: (string | undefined)[] = [];
const mockCaptureRef = jest.fn(async (ref: unknown) => {
  const node = (ref as { current?: { props?: { testID?: string } } })?.current;
  capturedRefTestIDs.push(node?.props?.testID);
  return 'file:///mock-cache/pet-share-card.png';
});
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import i18n from '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { PetShareScreen } from './index';

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

async function renderScreen() {
  const screen = await render(<PetShareScreen />);
  await waitFor(() => expect(screen.getByTestId('pet-share-screen')).toBeTruthy());
  return screen;
}

describe('PetShareScreen — origem do sheet /pet-share-format (#508)', () => {
  beforeEach(() => {
    mockRouterBack.mockClear();
    mockRouterPush.mockClear();
    mockSetOptions.mockClear();
    mockTrack.mockClear();
    mockIsAvailableAsync.mockClear();
    mockShareAsync.mockClear();
    mockCaptureRef.mockClear();
    capturedRefTestIDs.length = 0;
    mockIsAvailableAsync.mockResolvedValue(true);
    mockShareAsync.mockResolvedValue(undefined);
    mockSearchParams.petId = 'pet-1';
    mockUsePetProfileById.mockReturnValue({ isLoading: false, data: PET });
    useSheetReturnStore.setState({ petShareChoice: null });
  });

  it('tocar em identity empurra a rota /pet-share-format com o template no param, sem abrir sheet local', async () => {
    const { getByTestId } = await renderScreen();

    await press(getByTestId('pet-share-identity'));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/pet-share-format',
      params: { template: 'identity' },
    });
    expect(mockTrack).toHaveBeenCalledWith('pet_share_template_selected', { template: 'identity' });
    // Nada foi capturado/compartilhado ainda — só a navegação aconteceu.
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('tocar em birthday (disponível hoje) empurra a rota com template=birthday', async () => {
    const { getByTestId } = await renderScreen();

    await press(getByTestId('pet-share-birthday'));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/pet-share-format',
      params: { template: 'birthday' },
    });
  });

  // ==========================================================================================
  // A CERCA: a escolha VOLTA do sheet (marcador em `useSheetReturnStore.petShareChoice`, como se
  // `/pet-share-format` tivesse gravado e chamado `router.back()`) e o compartilhamento usa o
  // par (template, formato) exatamente como voltou — não um valor antigo, não um hardcoded.
  // ==========================================================================================
  it('CERCA: a escolha (identity, stories) que volta do sheet captura e compartilha o card certo', async () => {
    await renderScreen();

    await act(async () => {
      useSheetReturnStore.getState().completePetShareChoice({ template: 'identity', format: 'stories' });
    });

    await waitFor(() => expect(mockCaptureRef).toHaveBeenCalled());
    expect(capturedRefTestIDs).toEqual(['pet-share-card-identity-stories']);
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///mock-cache/pet-share-card.png',
      expect.objectContaining({ dialogTitle: expect.any(String) }),
    );
    await waitFor(() =>
      expect(mockTrack).toHaveBeenCalledWith('pet_share_completed', { template: 'identity', format: 'stories' }),
    );
    // O marcador é consumido — não sobrevive para o próximo foco reexecutar o compartilhamento.
    expect(useSheetReturnStore.getState().petShareChoice).toBeNull();
  });

  it('CERCA: a escolha (birthday, feed) captura o card de ANIVERSÁRIO no formato feed — nunca o de identity', async () => {
    await renderScreen();

    await act(async () => {
      useSheetReturnStore.getState().completePetShareChoice({ template: 'birthday', format: 'feed' });
    });

    await waitFor(() => expect(mockCaptureRef).toHaveBeenCalled());
    expect(capturedRefTestIDs).toEqual(['pet-share-card-birthday-feed']);
    await waitFor(() =>
      expect(mockTrack).toHaveBeenCalledWith('pet_share_completed', { template: 'birthday', format: 'feed' }),
    );
  });

  it('falha na captura mostra erro na TELA (o sheet já fechou) e não trava a tela', async () => {
    mockCaptureRef.mockRejectedValueOnce(new Error('capture failed'));
    const { getByTestId } = await renderScreen();

    await act(async () => {
      useSheetReturnStore.getState().completePetShareChoice({ template: 'identity', format: 'feed' });
    });

    await waitFor(() => expect(getByTestId('pet-share-error')).toBeTruthy());
    expect(mockTrack).not.toHaveBeenCalledWith('pet_share_completed', expect.anything());
  });

  it('sem escolha pendente no foco, não captura nem compartilha nada', async () => {
    await renderScreen();

    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
  });
});

// ============================================================================================
// #502 · O ÚLTIMO DÉBITO DE `check-header-shown-layout.js`, pago pelo conserto do `DrPetChat`.
//
// Reverta o `navigation.setOptions()` para um `<Stack.Screen options={{ headerShown: true, title }}>`
// e as duas asserções abaixo caem: a primeira porque o título deixa de sair por `setOptions`, a
// segunda porque `Stack` não existe no mock de `expo-router` deste arquivo. A cerca de LINT
// (`check-header-shown-layout.js`, agora com a lista de débito VAZIA) cobra a outra metade.
// ============================================================================================
describe('PetShareScreen — header do _layout, título da tela (#502)', () => {
  beforeEach(() => {
    mockSetOptions.mockClear();
    mockSearchParams.petId = 'pet-1';
    mockUsePetProfileById.mockReturnValue({ isLoading: false, data: PET });
    useSheetReturnStore.setState({ petShareChoice: null });
  });

  it('entrega o título com o NOME do pet por navigation.setOptions, sem declarar Stack.Screen', async () => {
    await renderScreen();

    expect(mockSetOptions).toHaveBeenCalledWith({ title: 'Cards de Nina' });
  });

  // O fallback existe porque o nome só chega depois do fetch por `petId`: durante o loading o
  // header já precisa de um texto, e ele não pode ser o nome de outro pet nem string vazia.
  it('durante o loading o título usa o fallback, nunca uma string vazia', async () => {
    mockUsePetProfileById.mockReturnValue({ isLoading: true, data: undefined as never });

    await render(<PetShareScreen />);

    const titles = mockSetOptions.mock.calls.map(([options]) => (options as { title: string }).title);
    expect(titles).not.toContain('');
    expect(titles.at(-1)).toBe(`Cards de ${i18n.t('common.petFallbackName')}`);
  });
});
