jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

const routerReplaceCalls: string[] = ((globalThis as Record<string, unknown>)
  .__ninoSignUpReplaceCalls ??= []) as string[];
jest.mock('expo-router', () => {
  const calls = ((globalThis as Record<string, unknown>).__ninoSignUpReplaceCalls ??=
    []) as string[];
  return { router: { replace: (href: string) => calls.push(href) } };
});

const signUpState: { status: 'missing_requirements' | 'complete' } = {
  status: 'missing_requirements',
};
const mockCreate = jest.fn(async () => ({ error: null }));
const mockSendEmailCode = jest.fn(async () => ({ error: null }));
const mockVerifyEmailCode = jest.fn(async () => ({ error: null }));
const mockFinalize = jest.fn(async () => ({ error: null }));
jest.mock('@clerk/expo', () => ({
  useSignUp: () => ({
    signUp: {
      get status() {
        return signUpState.status;
      },
      create: mockCreate,
      verifications: {
        sendEmailCode: mockSendEmailCode,
        verifyEmailCode: mockVerifyEmailCode,
      },
      finalize: mockFinalize,
    },
  }),
}));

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
import { SignUpSheet } from './SignUpSheet';

describe('SignUpSheet', () => {
  beforeEach(() => {
    signUpState.status = 'missing_requirements';
    routerReplaceCalls.length = 0;
    mockTrack.mockClear();
    mockCreate.mockClear();
    mockSendEmailCode.mockClear();
    mockVerifyEmailCode.mockClear();
    mockFinalize.mockClear();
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

  async function fillForm(getByTestId: (testID: string) => unknown) {
    await act(async () => {
      fireEvent.changeText(getByTestId('signup-email-input') as never, 'dono@nino.app');
    });
    await act(async () => {
      fireEvent.press(getByTestId('signup-submit') as never);
    });
  }

  it('envia só o email e avança para a verificação por código — SEM SENHA', async () => {
    const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

    expect(queryByTestId('signup-password-input')).toBeNull();

    await fillForm(getByTestId);

    await waitFor(() => expect(queryByTestId('signup-code-input')).toBeTruthy());
    expect(mockCreate).toHaveBeenCalledWith({ emailAddress: 'dono@nino.app' });
    expect(mockSendEmailCode).toHaveBeenCalled();
    expect(queryByTestId('signup-password-input')).toBeNull();
  });

  it('confirma o código, finaliza o signup e chama o retorno de sucesso', async () => {
    const onSuccess = jest.fn();
    mockVerifyEmailCode.mockImplementationOnce(async () => {
      signUpState.status = 'complete';
      return { error: null };
    });
    const { getByTestId } = await render(<SignUpSheet onSuccess={onSuccess} />);

    await fillForm(getByTestId);
    await waitFor(() => expect(getByTestId('signup-code-input')).toBeTruthy());
    await act(async () => {
      fireEvent.changeText(getByTestId('signup-code-input'), '123456');
    });
    await act(async () => {
      fireEvent.press(getByTestId('signup-verify-submit'));
    });

    await waitFor(() => expect(mockFinalize).toHaveBeenCalled());
    expect(mockTrack).toHaveBeenCalledWith('signup_completed');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('oferece a entrada pra quem já tem conta, trocando o sheet em vez de empilhar (#478)', async () => {
    const { getByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

    await act(async () => {
      fireEvent.press(getByTestId('signup-has-account'));
    });

    expect(routerReplaceCalls).toEqual(['/sign-in']);
  });

  it('a entrada some no passo do código — não se oferece login a quem já está cadastrando', async () => {
    const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

    expect(queryByTestId('signup-has-account')).toBeTruthy();

    await fillForm(getByTestId);
    await waitFor(() => expect(queryByTestId('signup-code-input')).toBeTruthy());

    expect(queryByTestId('signup-has-account')).toBeNull();
  });

  describe('o CTA continua alcançável com o teclado aberto (#574)', () => {
    it.each([
      ['form', 'signup-submit'],
      ['verify', 'signup-verify-submit'],
    ])('no passo do %s: a casca rola, cede ao teclado, e o CTA vive DENTRO dela', async (passo, cta) => {
      const screen = await render(<SignUpSheet onSuccess={jest.fn()} />);
      if (passo === 'verify') {
        await fillForm(screen.getByTestId);
        await waitFor(() => expect(screen.getByTestId('signup-code-input')).toBeTruthy());
      }

      const casca = screen.getByTestId('signup-sheet');
      expect(casca.props.automaticallyAdjustKeyboardInsets).toBe(true);
      expect(casca.props.keyboardShouldPersistTaps).toBe('handled');
      expect(within(casca).getByTestId(cta)).toBeTruthy();
    });
  });

  describe('Apple Sign-In nativo (#534)', () => {
    it('sessão criada chama setActive com ela E o onSuccess', async () => {
      const onSuccess = jest.fn();
      const { getByTestId } = await render(<SignUpSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signup-apple-submit'));
      });

      await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
      expect(mockSetActive).toHaveBeenCalledWith({ session: 'sess_apple_123' });
      expect(mockTrack).toHaveBeenCalledWith('signup_apple_completed');
    });

    it('cancelamento (sem sessão, sem exceção) não mostra NENHUMA mensagem de erro', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => ({
        createdSessionId: null,
        setActive: mockSetActive,
      }));
      const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signup-apple-submit'));
      });

      await waitFor(() => expect(mockStartAppleAuthenticationFlow).toHaveBeenCalled());
      expect(queryByTestId('signup-apple-error')).toBeNull();
      expect(onSuccess).not.toHaveBeenCalled();
      expect(mockSetActive).not.toHaveBeenCalled();
    });

    it('exceção com code ERR_REQUEST_CANCELED também não mostra mensagem nenhuma', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => {
        throw { code: 'ERR_REQUEST_CANCELED' };
      });
      const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signup-apple-submit'));
      });

      await waitFor(() => expect(mockStartAppleAuthenticationFlow).toHaveBeenCalled());
      expect(queryByTestId('signup-apple-error')).toBeNull();
      expect(onSuccess).not.toHaveBeenCalled();
    });

    const CLERK_RAW_APPLE_MESSAGE = 'Clerk: Session token is invalid.\n\n(code="apple_invalid")\n\n';

    it('erro genérico mostra copy traduzida, NUNCA a mensagem crua do Clerk', async () => {
      const onSuccess = jest.fn();
      mockStartAppleAuthenticationFlow.mockImplementation(async () => {
        throw new Error(CLERK_RAW_APPLE_MESSAGE);
      });
      const { getByTestId } = await render(<SignUpSheet onSuccess={onSuccess} />);

      await act(async () => {
        fireEvent.press(getByTestId('signup-apple-submit'));
      });

      await waitFor(() => expect(getByTestId('signup-apple-error')).toBeTruthy());
      expect(getByTestId('signup-apple-error').props.children).toBe(
        'Não consegui concluir com a Apple agora. Tenta de novo.'
      );
      expect(String(getByTestId('signup-apple-error').props.children)).not.toMatch(/Clerk|code=|Docs:/);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(mockTrack).toHaveBeenCalledWith('signup_apple_failed', { detail: CLERK_RAW_APPLE_MESSAGE });
    });

    it('some em Android — a Apple é opção só no iOS', async () => {
      Platform.OS = 'android';
      const { queryByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

      expect(queryByTestId('signup-apple-submit')).toBeNull();
    });

    it('some no passo do código — a Apple é alternativa ao e-mail, não ao código', async () => {
      const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

      expect(queryByTestId('signup-apple-submit')).toBeTruthy();

      await fillForm(getByTestId);
      await waitFor(() => expect(queryByTestId('signup-code-input')).toBeTruthy());

      expect(queryByTestId('signup-apple-submit')).toBeNull();
    });
  });
});
