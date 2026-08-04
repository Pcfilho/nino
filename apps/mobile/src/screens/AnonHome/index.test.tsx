jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// ============================================================================================
// #347 · spec-06 §9.6 — a CASA ANÔNIMA e a CERCA do sheet "Fazer outro".
//
// Duas coisas são medidas aqui, e as duas são decisões de produto, não de layout:
//
// 1. O tutor que volta SEM conta encontra o cartoon dele e o Nino. O convite de conta é
//    convite: recusável, sem beco sem saída, e compartilhar/salvar continuam livres.
// 2. O sheet pergunta DE QUEM antes de POR QUÊ. A asserção é uma CERCA de ordem: a UI de
//    motivo tem que estar AUSENTE até o ramo "do mesmo pet" ser escolhido, e ausente por
//    completo no ramo "de outro pet" (decisão recusada §11.6 — abrir com "não gostou?" planta
//    insatisfação que não existia e contamina o dado).
//
// Como no corredor anônimo da #340, a árvore é renderizada SEM ClerkProvider/AuthProvider/
// BillingProvider: um `useAuth()`/`useBilling()` novo em qualquer componente desta casa lança
// na renderização e derruba estes testes. É a cerca comportamental do "sem conta".
// ============================================================================================

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

// #508: a casa anônima passou a segurar os `ShareCard` (execução de compartilhar/salvar, ver
// `useShareCorridorExecutor`) fora da tela, pelo tempo de vida inteiro dela — não só quando o
// sheet `/share-format` está aberto. Estes módulos nativos entram no import estático da tela por
// causa disso; sem mock, `expo-media-library` estoura ("Super expression must either be null or a
// function") fora de um device de verdade.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
}));

const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockSaveToLibraryAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: (...args: unknown[]) => mockSaveToLibraryAsync(...args),
}));

// Guarda a LARGURA do nó capturado — os dois `ShareCard` pré-renderizados usam o mesmo testID
// estático "share-card" (ver `ShareCard.tsx`); a largura (270 stories / 360 feed) é o que
// distingue qual formato foi de fato capturado.
const capturedRefWidths: (number | undefined)[] = [];
const mockCaptureRef = jest.fn(async (ref: unknown) => {
  const node = (ref as { current?: { props?: { style?: { width?: number } } } })?.current;
  capturedRefWidths.push(node?.props?.style?.width);
  return 'file:///mock-cache/share-card.png';
});
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    back: jest.fn(),
  },
  // `useFocusEffect` real exige um navegador montado. O stub roda o efeito como um useEffect,
  // que é exatamente o comportamento na primeira exibição da tela.
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('@/components/ui/NinoMascot', () => ({ NinoMascot: () => null }));

const mockGetLatestCartoon = jest.fn();
jest.mock('@/lib/localCartoon', () => ({
  getLatestCartoon: () => mockGetLatestCartoon(),
}));

const mockGetPendingGeneration = jest.fn();
jest.mock('@/lib/pendingGeneration', () => ({
  getPendingGeneration: () => mockGetPendingGeneration(),
}));

const mockIsDismissed = jest.fn();
const mockDismiss = jest.fn(async () => undefined);
jest.mock('@/lib/signupInvite', () => ({
  isSignupInviteDismissed: () => mockIsDismissed(),
  dismissSignupInvite: () => mockDismiss(),
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { AnonHomeScreen } from './index';

const CARTOON = {
  jobId: 'job-1',
  uri: 'file:///documents/cartoons/job-1.png',
  createdAt: '2026-07-24T10:00:00.000Z',
};

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

async function renderHome() {
  const screen = await render(<AnonHomeScreen />);
  await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());
  return screen;
}

describe('AnonHomeScreen — casa anônima (#347, spec-06 §9.6)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockPush.mockClear();
    mockReplace.mockClear();
    mockDismiss.mockClear();
    mockGetLatestCartoon.mockResolvedValue(CARTOON);
    mockGetPendingGeneration.mockResolvedValue(null);
    mockIsDismissed.mockResolvedValue(false);
    useSheetReturnStore.setState({ signUpCompleted: false, shareChoice: null });
    mockShareAsync.mockClear();
    mockSaveToLibraryAsync.mockClear();
    mockCaptureRef.mockClear();
    capturedRefWidths.length = 0;
  });

  it('mostra o cartoon salvo localmente e o Nino', async () => {
    const { getByTestId } = await renderHome();

    // `expo-image` normaliza `source` para array; o que importa é que a fonte é o arquivo
    // `file://` do device (o cartoon guardado), nunca uma signed URL que já expirou.
    expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: CARTOON.uri }]);
    expect(getByTestId('anon-home-nino')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('anon_home_viewed', { has_cartoon: true });
  });

  it('compartilhar e salvar levam ao MESMO sheet de formato do reveal, sem conta', async () => {
    const { getByTestId } = await renderHome();

    await press(getByTestId('anon-home-share'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/share-format',
      params: { portraitUrl: CARTOON.uri, jobId: CARTOON.jobId, intent: 'share' },
    });

    await press(getByTestId('anon-home-save'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/share-format',
      params: { portraitUrl: CARTOON.uri, jobId: CARTOON.jobId, intent: 'save' },
    });
  });

  // ==========================================================================================
  // #508 — a SEGUNDA origem do sheet `/share-format`. O reveal (`SingleReveal`) já é coberto por
  // `shareCorridorAnonimo.test.tsx`; esta casa é a outra ponta que a issue exige funcionando: a
  // execução (captureRef + Sharing/MediaLibrary) mudou do sheet — já fechado quando o resultado
  // chega — para QUEM SOBREVIVE ao fechamento, e aqui é a casa anônima, não o reveal.
  // ==========================================================================================
  it('CERCA (#508): a escolha que volta do sheet executa AQUI, no formato certo, sem conta', async () => {
    const { getByTestId } = await renderHome();

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
    });

    await waitFor(() => expect(mockCaptureRef).toHaveBeenCalled());
    // feed é 360×360 — stories seria 270×480 (`DIMENSIONS` em `ShareCard.tsx`). A largura prova
    // o FORMATO, porque os dois cards pré-renderizados compartilham o mesmo testID "share-card".
    expect(capturedRefWidths).toEqual([360]);
    await waitFor(() =>
      expect(mockShareAsync).toHaveBeenCalledWith(
        'file:///mock-cache/share-card.png',
        expect.anything(),
      ),
    );
    // O marcador é consumido — não sobrevive para o próximo foco reexecutar o compartilhamento.
    expect(useSheetReturnStore.getState().shareChoice).toBeNull();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('CERCA (#508): salvar pelo mesmo mecanismo grava o arquivo capturado na galeria, sem conta', async () => {
    await renderHome();

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'stories', intent: 'save' });
    });

    await waitFor(() =>
      expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///mock-cache/share-card.png'),
    );
    expect(capturedRefWidths).toEqual([270]);
  });

  it('o convite de conta é recusável, e recusar NÃO fecha a porta (o link aparece)', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    expect(getByTestId('anon-home-signup-invite')).toBeTruthy();
    // Cartão e link dizem a mesma coisa: os dois juntos seriam insistência, não convite.
    expect(queryByTestId('anon-home-signup-link')).toBeNull();

    await press(getByTestId('anon-home-signup-decline'));

    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(mockDismiss).toHaveBeenCalled();
    // Recusar não pode virar beco: nem navegação forçada, nem perda do caminho pra conta.
    expect(mockPush).not.toHaveBeenCalled();
    expect(getByTestId('anon-home-signup-link')).toBeTruthy();
    // E a casa continua inteira: o cartoon e o "fazer outro" seguem lá.
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  it('recusa persistida: quem já disse "agora não" não vê o cartão de novo', async () => {
    mockIsDismissed.mockResolvedValue(true);
    const { getByTestId, queryByTestId } = await renderHome();

    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(getByTestId('anon-home-signup-link')).toBeTruthy();
  });

  it('aceitar o convite abre o signup (rota formSheet), sem prender o cartoon', async () => {
    const { getByTestId } = await renderHome();

    await press(getByTestId('anon-home-signup-accept'));

    expect(mockPush).toHaveBeenCalledWith('/sign-up');
  });

  // A TELA nunca navega por conta própria depois do signup — ela avisa a rota e para. Quem decide
  // para onde ir é `app/anon-home.tsx`, que tem `useAuth` e sabe se o pet nasceu (#439); a cerca
  // desse despacho vive em `src/__tests__/anonHomeSignup.test.tsx`.
  //
  // Esta cerca sobrou da época em que o signup daqui não levava a lugar nenhum, e mudou de
  // sentido em vez de sumir: hoje ela guarda a SEPARAÇÃO — a tela avisa, a rota navega. Se alguém
  // puser um `router.replace` aqui dentro, ela quebra, e é isso que se quer.
  it('a tela avisa a rota e não navega sozinha depois do signup', async () => {
    const onSignupCompleted = jest.fn();
    const screen = await render(<AnonHomeScreen onSignupCompleted={onSignupCompleted} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    expect(onSignupCompleted).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId('anon-home-screen')).toBeTruthy();
  });

  // O portão manda para cá também quem JÁ TEM CONTA e ainda não tem pet semeado (#439). Oferecer
  // "criar conta" a ele seria o mesmo esquecimento que esta casa existe para apagar. Quem decide é
  // a ROTA (`app/anon-home.tsx`, que é onde `useAuth()` pode viver) — a tela segue sem tocar em
  // auth, que é a cerca do "sem conta" declarada no topo deste arquivo.
  it('sem convite (tutor já tem conta): nem cartão, nem link, e a casa segue inteira', async () => {
    mockIsDismissed.mockResolvedValue(false);
    const screen = await render(<AnonHomeScreen showSignupInvite={false} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    expect(screen.queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(screen.queryByTestId('anon-home-signup-link')).toBeNull();
    expect(screen.getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(screen.getByTestId('anon-home-another')).toBeTruthy();
  });

  // CERCA anti-regressão de INTEGRAÇÃO, e o bug é medido, não suposto: `signUpCompleted` é um
  // sinal GLOBAL e PEGAJOSO (`useSheetReturnStore`), e até a #347 a `/capture` era a única rota
  // que empurrava `/sign-up` — logo, a única que precisava consumi-lo. A casa virou a segunda
  // produtora. Sem consumir o que ela mesma disparou, o flag sobrevive; o próximo "Fazer outro"
  // empilha `/capture`, que lê o flag velho, dispara o seed sem `species` (store em memória,
  // vazio na sessão de retorno) e recebe o tutor com `pet-seed-error` em vermelho — na tela pra
  // onde vai o CTA principal desta casa.
  it('consome o sinal de signup que ela mesma disparou (senão envenena a /capture)', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    await press(getByTestId('anon-home-signup-accept'));
    expect(mockPush).toHaveBeenCalledWith('/sign-up');

    // O sheet fecha com sucesso: é a rota `/sign-up` quem levanta o flag, sem saber quem a abriu.
    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);
    // E o convite não sobrevive à conta que ele mesmo criou: nem cartão, nem link.
    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(queryByTestId('anon-home-signup-link')).toBeNull();
    // A casa continua inteira — o cartoon e a saída seguem lá.
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  // CERCA do §9.5: com job em voo, a casa EMPILHA a captura (push, nunca replace), pra que a
  // retomada aconteça sem custar ao tutor o caminho de volta ao cartoon que ele já tem.
  it('com job em voo empilha a captura por cima da casa, preservando a volta', async () => {
    mockGetPendingGeneration.mockResolvedValue({ jobId: 'job-2', startedAt: '2026-07-25T09:00:00.000Z' });
    const { getByTestId } = await renderHome();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/capture'));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('sem job em voo a casa não empilha nada', async () => {
    await renderHome();
    expect(mockPush).not.toHaveBeenCalled();
  });

  // #371 · a outra ponta do LAÇO DE UM PULO. A saída da captura chega aqui com `skipResume`, e sem
  // obedecer isso a casa empilharia `/capture` de volta — o tutor toca "Agora não" na captura e
  // volta pra captura. O marcador continua no disco: a geração não se perde, só esta chegada não
  // age sobre ela.
  it('com job em voo MAS chegando como saída da captura, não devolve o tutor pra lá', async () => {
    mockGetPendingGeneration.mockResolvedValue({
      jobId: 'job-2',
      startedAt: '2026-07-25T09:00:00.000Z',
    });
    const screen = await render(<AnonHomeScreen resumePendingGeneration={false} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    expect(mockPush).not.toHaveBeenCalledWith('/capture');
    // E a casa continua inteira: o cartoon dele está lá, que é o ponto de ter saído pra cá.
    expect(screen.getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  // S1: o "Fazer outro" EMPILHA /capture, então a casa continua montada por baixo. Sem reler ao
  // voltar, ela mostraria o cartoon ANTIGO e o compartilhar exportaria o jobId errado.
  it('ao voltar da captura a casa relê o disco e mostra o cartoon NOVO', async () => {
    const { getByTestId, rerender } = await renderHome();
    expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: CARTOON.uri }]);

    const novo = {
      jobId: 'job-2',
      uri: 'file:///documents/cartoons/job-2.png',
      createdAt: '2026-07-25T11:00:00.000Z',
    };
    mockGetLatestCartoon.mockResolvedValue(novo);

    // Refocar a tela (o stub de useFocusEffect roda o efeito de novo a cada foco).
    await act(async () => {
      rerender(<AnonHomeScreen key="refocus" />);
    });

    await waitFor(() =>
      expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: novo.uri }]),
    );
  });

  it('sem cartoon no disco a casa não vira beco: o "fazer outro" continua', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);
    const { getByTestId, queryByTestId } = await renderHome();

    expect(queryByTestId('anon-home-cartoon')).toBeNull();
    expect(getByTestId('anon-home-no-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  // ADR 0007 regra 3: afeto triangulado só vale HONESTO. A saudação padrão diz "guardei o cartoon
  // aqui pra você", e ela era incondicional — na única tela do app que informa que o cartoon
  // sumiu, o Nino afirmava tê-lo guardado. Duas frases contraditórias na mesma dobra.
  it('sem cartoon, o Nino não promete ter guardado o cartoon', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);
    const { getByTestId, queryByText } = await renderHome();

    expect(queryByText(/Guardei o cartoon/)).toBeNull();
    expect(getByTestId('anon-home-nino')).toBeTruthy();
  });

  it('com cartoon, a saudação volta a ser a que promete o arquivo guardado', async () => {
    const { getByText } = await renderHome();

    expect(getByText(/Guardei o cartoon aqui pra você/)).toBeTruthy();
  });
});

// A ordem "de quem antes de por quê" (§9.6 / §11.6) e o conteúdo do sheet viraram cerca de
// `AnotherCartoonScreen.test.tsx` — a rota `/another-cartoon` não renderiza mais dentro desta
// árvore (#508). O que sobra AQUI é só a integração: o botão empilha a rota, e o sinal que ela
// devolve por `useSheetReturnStore` empilha a captura.
describe('AnonHomeScreen — "Fazer outro" é rota, não sheet embutido (#347/#508)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockPush.mockClear();
    mockReplace.mockClear();
    mockGetLatestCartoon.mockResolvedValue(CARTOON);
    mockGetPendingGeneration.mockResolvedValue(null);
    mockIsDismissed.mockResolvedValue(true);
    useSheetReturnStore.setState({ anotherCartoonAction: null });
  });

  it('"Fazer outro" empilha a rota `/another-cartoon`, sem sheet embutido', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    await press(getByTestId('anon-home-another'));

    expect(mockPush).toHaveBeenCalledWith('/another-cartoon');
    expect(queryByTestId('another-cartoon-subject')).toBeNull();
  });

  it('ao voltar da rota com uma escolha, empilha a captura e consome o sinal', async () => {
    const { getByTestId } = await renderHome();
    mockPush.mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeAnotherCartoon({ subject: 'same_pet', tags: [] });
    });

    expect(mockPush).toHaveBeenCalledWith('/capture');
    expect(useSheetReturnStore.getState().anotherCartoonAction).toBeNull();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('sem escolha nenhuma (voltou pelo gesto nativo) não empilha a captura sozinha', async () => {
    await renderHome();
    expect(mockPush).not.toHaveBeenCalledWith('/capture');
  });
});
