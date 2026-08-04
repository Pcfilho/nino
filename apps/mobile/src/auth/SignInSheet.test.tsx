jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

// O `status` é um GETTER sobre estado mutável, não um valor congelado — mesmo padrão do
// `SignUpSheet.test.tsx`, e pelo mesmo motivo que `docs/agents/cercas-de-teste.md` registra: o
// defeito plausível aqui é TEMPORAL. `signIn.emailCode.verifyCode()` é o que muda o status, e a
// decisão do componente ("finalizo ou aviso que não deu?") é lida DEPOIS dessa chamada. Um mock
// que devolvesse `status: 'complete'` fixo apagaria justamente o ramo que protege o tutor de sair
// do sheet achando que entrou.
const signInState: { status: 'needs_first_factor' | 'needs_second_factor' | 'complete' } = {
  status: 'needs_first_factor',
};
const mockSendCode = jest.fn(async () => ({ error: null as { message: string } | null }));
const mockVerifyCode = jest.fn(async () => {
  signInState.status = 'complete';
  return { error: null as { message: string } | null };
});
const mockFinalize = jest.fn(async () => ({ error: null as { message: string } | null }));
jest.mock('@clerk/expo', () => ({
  useSignIn: () => ({
    signIn: {
      get status() {
        return signInState.status;
      },
      emailCode: {
        sendCode: mockSendCode,
        verifyCode: mockVerifyCode,
      },
      finalize: mockFinalize,
    },
  }),
}));

// #534: mock separado do `@clerk/expo/apple` — é um subpath de export distinto do `@clerk/expo`
// mockado acima (confirmado em `node_modules/@clerk/expo/package.json`: "./apple" tem seu próprio
// entry point), então os dois mocks não têm relação entre si.
const mockSetActive = jest.fn(async () => undefined);
const mockStartAppleAuthenticationFlow = jest.fn(async (): Promise<{
  createdSessionId: string | null;
  setActive: typeof mockSetActive;
}> => ({
  createdSessionId: 'sess_apple_123',
  setActive: mockSetActive,
}));
jest.mock('@clerk/expo/apple', () => ({
  useSignInWithApple: () => ({
    startAppleAuthenticationFlow: mockStartAppleAuthenticationFlow,
  }),
}));

import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import '@/i18n';
import { SignInSheet } from './SignInSheet';

describe('SignInSheet (#478 — a entrada que faltava; auth sem senha)', () => {
  beforeEach(() => {
    signInState.status = 'needs_first_factor';
    mockTrack.mockClear();
    mockSendCode.mockClear();
    mockSendCode.mockImplementation(async () => ({ error: null }));
    mockVerifyCode.mockClear();
    mockVerifyCode.mockImplementation(async () => {
      signInState.status = 'complete';
      return { error: null };
    });
    mockFinalize.mockClear();
    mockFinalize.mockImplementation(async () => ({ error: null }));
    Platform.OS = 'ios';
    mockSetActive.mockClear();
    mockStartAppleAuthenticationFlow.mockClear();
    mockStartAppleAuthenticationFlow.mockImplementation(async () => ({
      createdSessionId: 'sess_apple_123',
      setActive: mockSetActive,
    }));
  });

  afterEach(() => {
    Platform.OS = 'ios';
  });

  async function fillEmailAndSubmit(getByTestId: (testID: string) => never) {
    await act(async () => {
      fireEvent.changeText(getByTestId('signin-email-input'), 'dono@nino.app');
    });
    await act(async () => {
      fireEvent.press(getByTestId('signin-submit'));
    });
  }

  async function fillEmailCodeAndSubmit(getByTestId: (testID: string) => never) {
    await fillEmailAndSubmit(getByTestId);
    await waitFor(() => expect(getByTestId('signin-code-input')).toBeTruthy());
    await act(async () => {
      fireEvent.changeText(getByTestId('signin-code-input'), '123456');
    });
    await act(async () => {
      fireEvent.press(getByTestId('signin-verify-submit'));
    });
  }

  it('entra em DOIS passos — e-mail, código, finalize — e nunca pede senha', async () => {
    const onSuccess = jest.fn();
    const { getByTestId, queryByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    // Controle negativo da cerca (c): a senha não existe em lugar nenhum do fluxo de entrada.
    expect(queryByTestId('signin-password-input')).toBeNull();

    await fillEmailCodeAndSubmit(getByTestId as never);

    await waitFor(() => expect(mockFinalize).toHaveBeenCalled());
    expect(mockSendCode).toHaveBeenCalledWith({ emailAddress: 'dono@nino.app' });
    expect(mockVerifyCode).toHaveBeenCalledWith({ code: '123456' });
    expect(mockTrack).toHaveBeenCalledWith('signin_completed');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(queryByTestId('signin-password-input')).toBeNull();
  });

  // O MOCK IMITA O ERRO REAL DO CLERK, e isso é o ponto. Um objeto `{ message: 'Invalid code' }`
  // limpo não existe em produção e ficaria verde sobre o defeito: `ClerkError.message` é texto de
  // desenvolvedor, formatado como `Clerk: <msg>\n\n(code="...")\n\nDocs: <url>`. Mock que higieniza
  // a dependência apaga o defeito junto.
  const CLERK_RAW_MESSAGE =
    'Clerk: Identifier is invalid.\n\n(code="form_identifier_not_found")\n\n';

  it('e-mail inválido no envio do código mostra a fala do Nino, NUNCA a mensagem crua do Clerk', async () => {
    const onSuccess = jest.fn();
    mockSendCode.mockImplementation(async () => ({ error: { message: CLERK_RAW_MESSAGE } }));
    const { getByTestId, queryByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    await fillEmailAndSubmit(getByTestId as never);

    // `-message` porque o aviso virou `Banner` (§7/§8.3 de `padroes-de-tela.md`: erro é Banner,
    // nunca `<Text>` solto) — `signin-error` continua sendo o contêiner, e a frase mora no filho.
    await waitFor(() => expect(getByTestId('signin-error')).toBeTruthy());
    expect(getByTestId('signin-error-message').props.children).toBe(
      'Não consegui entrar com esses dados. Confere e tenta de novo.'
    );
    expect(String(getByTestId('signin-error-message').props.children)).not.toMatch(/Clerk|code=|Docs:/);
    expect(queryByTestId('signin-code-input')).toBeNull();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('signin_failed', {
      step: 'send-code',
      detail: CLERK_RAW_MESSAGE,
    });
  });

  const CLERK_RAW_CODE_MESSAGE =
    'Clerk: Incorrect code.\n\n(code="form_code_incorrect")\n\n';

  it('código errado mostra a fala do Nino, NUNCA a mensagem crua do Clerk', async () => {
    const onSuccess = jest.fn();
    mockVerifyCode.mockImplementation(async () => ({ error: { message: CLERK_RAW_CODE_MESSAGE } }));
    const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    await fillEmailCodeAndSubmit(getByTestId as never);

    await waitFor(() => expect(getByTestId('signin-verify-error')).toBeTruthy());
    expect(getByTestId('signin-verify-error-message').props.children).toBe(
      'Não consegui entrar com esses dados. Confere e tenta de novo.'
    );
    expect(String(getByTestId('signin-verify-error-message').props.children)).not.toMatch(
      /Clerk|code=|Docs:/
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(mockFinalize).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('signin_failed', {
      step: 'verify',
      detail: CLERK_RAW_CODE_MESSAGE,
    });
  });

  // `signIn.finalize()` do Clerk LANÇA quando não há `createdSessionId`, e esse `throw` fica FORA
  // do wrapper que converte erro em `{ error }` (diferente do `signUp.finalize`). Sem `catch` no
  // componente, a rejeição vira unhandled, o `finally` desliga o spinner e o tutor fica com um
  // botão que pisca e não faz nada. Falha silenciosa é o pior tipo, e é a que nenhum mock
  // "comportado" reproduz — por isso este teste LANÇA em vez de devolver `{ error }`.
  it('exceção no finalize vira aviso na tela, não botão morto', async () => {
    const onSuccess = jest.fn();
    mockFinalize.mockImplementation(async () => {
      throw new Error('Cannot finalize sign-in without a created session.');
    });
    const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    await fillEmailCodeAndSubmit(getByTestId as never);

    await waitFor(() => expect(getByTestId('signin-verify-error')).toBeTruthy());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('signin_failed', {
      step: 'threw',
      detail: 'Cannot finalize sign-in without a created session.',
    });
  });

  // O ramo que o mock congelado apagaria. Se o Clerk pedir um segundo fator que este app não
  // configurou, `verifyCode()` volta SEM erro e com status incompleto. Chamar `finalize()` aí (ou
  // pior, `onSuccess()`) fecharia o sheet com o tutor ainda deslogado, sem nada na tela dizendo
  // por quê — o pior tipo de falha, a que parece sucesso.
  it('status incompleto sem erro não é sucesso: avisa em vez de fechar o sheet', async () => {
    const onSuccess = jest.fn();
    mockVerifyCode.mockImplementation(async () => {
      signInState.status = 'needs_second_factor';
      return { error: null };
    });
    const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    await fillEmailCodeAndSubmit(getByTestId as never);

    await waitFor(() => expect(getByTestId('signin-verify-error')).toBeTruthy());
    expect(mockFinalize).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('signin_failed', { step: 'incomplete', detail: null });
  });

  it('falha no finalize também não é sucesso', async () => {
    const onSuccess = jest.fn();
    mockFinalize.mockImplementation(async () => ({ error: { message: 'session error' } }));
    const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

    await fillEmailCodeAndSubmit(getByTestId as never);

    await waitFor(() => expect(getByTestId('signin-verify-error')).toBeTruthy());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('signin_failed', {
      step: 'finalize',
      detail: 'session error',
    });
  });

  it('o botão do passo do e-mail só habilita com e-mail preenchido', async () => {
    const { getByTestId } = await render(<SignInSheet onSuccess={jest.fn()} />);

    expect(getByTestId('signin-submit').props.accessibilityState?.disabled).toBe(true);

    await act(async () => {
      fireEvent.changeText(getByTestId('signin-email-input'), 'dono@nino.app');
    });
    expect(getByTestId('signin-submit').props.accessibilityState?.disabled).toBe(false);
  });

  it('o botão do passo do código só habilita com código preenchido', async () => {
    const { getByTestId } = await render(<SignInSheet onSuccess={jest.fn()} />);

    await fillEmailAndSubmit(getByTestId as never);
    await waitFor(() => expect(getByTestId('signin-code-input')).toBeTruthy());

    expect(getByTestId('signin-verify-submit').props.accessibilityState?.disabled).toBe(true);

    await act(async () => {
      fireEvent.changeText(getByTestId('signin-code-input'), '123456');
    });
    expect(getByTestId('signin-verify-submit').props.accessibilityState?.disabled).toBe(false);
  });

  // #574 PELA PORTA DO TECLADO — a cerca que sobra depois da migração pro `SheetScreen`.
  //
  // A detente `[0.75, 1]` (`src/app/_layout.tsx`) NÃO tira o CTA de baixo do teclado sozinha: num
  // 375×667 ela dá ~500pt de sheet e o teclado come ~260pt do fundo com o campo em foco. O que
  // mantém "Continuar" alcançável é o conteúdo ROLAR por baixo do teclado, e
  // `automaticallyAdjustKeyboardInsets` é o que dá ao ScrollView o que rolar — sem ele o conteúdo é
  // MENOR que o sheet, a rolagem não existe, e o botão fica preso sob o teclado.
  //
  // A segunda asserção é a que impede o conserto errado: trocar a casca por `SheetScreen` sozinho
  // (que é uma View e não rola) ou pendurar o rodapé FORA do ScrollView passa na primeira e cai
  // aqui.
  describe('o CTA continua alcançável com o teclado aberto (#574)', () => {
    it.each([
      ['form', 'signin-submit'],
      ['verify', 'signin-verify-submit'],
    ])('no passo do %s: a casca rola, cede ao teclado, e o CTA vive DENTRO dela', async (passo, cta) => {
      const screen = await render(<SignInSheet onSuccess={jest.fn()} />);
      if (passo === 'verify') {
        await fillEmailAndSubmit(screen.getByTestId as never);
        await waitFor(() => expect(screen.getByTestId('signin-code-input')).toBeTruthy());
      }

      const casca = screen.getByTestId('signin-sheet');
      expect(casca.props.automaticallyAdjustKeyboardInsets).toBe(true);
      expect(casca.props.keyboardShouldPersistTaps).toBe('handled');
      expect(within(casca).getByTestId(cta)).toBeTruthy();
    });
  });

  // #534: entrada nativa com a Apple, ao lado do e-mail — só no passo do formulário e só no iOS
  // (o hook é um módulo `.ios`; nas outras plataformas o Clerk expõe um stub que lança).
  describe('Apple Sign-In nativo (#534)', () => {
    it('sessão criada chama setActive com ela E o onSuccess', async () => {
      const onSuccess = jest.fn();
      const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signin-apple-submit'));
      });

      await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
      expect(mockSetActive).toHaveBeenCalledWith({ session: 'sess_apple_123' });
      expect(mockTrack).toHaveBeenCalledWith('signin_apple_completed');
    });

    // O hook do Clerk instalado (`useSignInWithApple.ios.js`) ENGOLE `ERR_REQUEST_CANCELED`
    // por dentro — a Promise resolve normalmente com `createdSessionId: null`, o erro nunca
    // chega ao nosso `catch`. Um mock que fizesse `mockRejectedValue` aqui testaria um
    // comportamento que a lib instalada não tem: mediu-se o `.ios.js` real antes de escrever
    // esta cerca.
    it('cancelamento (sem sessão, sem exceção) não mostra NENHUMA mensagem de erro', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => ({
        createdSessionId: null,
        setActive: mockSetActive,
      }));
      const { getByTestId, queryByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signin-apple-submit'));
      });

      await waitFor(() => expect(mockStartAppleAuthenticationFlow).toHaveBeenCalled());
      expect(queryByTestId('signin-apple-error')).toBeNull();
      expect(onSuccess).not.toHaveBeenCalled();
      expect(mockSetActive).not.toHaveBeenCalled();
    });

    // Esta cerca guarda uma regra da APPLE, não um gosto: botão próprio de "Sign in with Apple" só
    // é aceito com o logo oficial, o título aprovado, as cores e as proporções dela. Um `Pressable`
    // de texto não tem como carregar `buttonType`/`buttonStyle`/`cornerRadius` — logo, se alguém
    // trocar o componente do sistema por um botão "no estilo do app", isto cai. O custo dessa
    // regressão é reprovação na revisão da App Store, e o app já carrega esse risco (#362).
    it('o botão é o NATIVO da Apple, não um botão de texto no estilo do app', async () => {
      const { getByTestId } = await render(<SignInSheet onSuccess={jest.fn()} />);

      const botao = getByTestId('signin-apple-submit');

      expect(botao.props.buttonType).toBeDefined();
      expect(botao.props.buttonStyle).toBeDefined();
      expect(botao.props.cornerRadius).toBeGreaterThan(0);
    });

    // Segunda linha de defesa: se uma versão futura do hook voltar a LANÇAR
    // `ERR_REQUEST_CANCELED` (contrato que já mudou entre libs deste tipo), o `catch` do
    // componente já sabe reconhecer o código e continuar silencioso.
    it('exceção com code ERR_REQUEST_CANCELED também não mostra mensagem nenhuma', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => {
        throw { code: 'ERR_REQUEST_CANCELED' };
      });
      const { getByTestId, queryByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signin-apple-submit'));
      });

      await waitFor(() => expect(mockStartAppleAuthenticationFlow).toHaveBeenCalled());
      expect(queryByTestId('signin-apple-error')).toBeNull();
      expect(onSuccess).not.toHaveBeenCalled();
    });

    const CLERK_RAW_APPLE_MESSAGE = 'Clerk: Session token is invalid.\n\n(code="apple_invalid")\n\n';

    it('erro genérico mostra copy traduzida, NUNCA a mensagem crua do Clerk', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => {
        throw new Error(CLERK_RAW_APPLE_MESSAGE);
      });
      const { getByTestId } = await render(<SignInSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signin-apple-submit'));
      });

      await waitFor(() => expect(getByTestId('signin-apple-error')).toBeTruthy());
      expect(getByTestId('signin-apple-error').props.children).toBe(
        'Não consegui entrar com a Apple agora. Tenta de novo.'
      );
      expect(String(getByTestId('signin-apple-error').props.children)).not.toMatch(/Clerk|code=|Docs:/);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(mockTrack).toHaveBeenCalledWith('signin_apple_failed', { detail: CLERK_RAW_APPLE_MESSAGE });
    });

    it('some em Android — a Apple é opção só no iOS', async () => {
      Platform.OS = 'android';
      const { queryByTestId } = await render(<SignInSheet onSuccess={jest.fn()} />);

      expect(queryByTestId('signin-apple-submit')).toBeNull();
    });
  });
});
