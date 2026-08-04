jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

// #478: o sheet passou a levar a porta de ENTRADA. Registro num array do `globalThis` em vez de
// `jest.fn()` porque o registro de módulos do Jest reavalia a fábrica e as instâncias não
// compartilham a mesma função — espionar por identidade dá falso vermelho (medido na #478).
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

// #534: `@clerk/expo/apple` é um subpath de export separado do `@clerk/expo` mockado acima
// (confirmado em `node_modules/@clerk/expo/package.json`), com mock próprio.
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

    // Controle negativo da cerca (c): a senha não existe em lugar nenhum do fluxo de cadastro.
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

  // #478 · a PORTA DE ENTRADA mora aqui, e a escolha do lugar é o que esta cerca protege. Toda
  // superfície que hoje pede conta abre este sheet (o reveal pela #341, a casa anônima pela
  // #439), então pendurar o "já tenho conta" nele faz as duas ganharem entrada sem inventar
  // superfície nova em tela nenhuma. Se alguém mover o link para uma tela só, as outras portas
  // voltam a ser becos para quem já tem conta — e é isso que a #478 existe para matar.
  it('oferece a entrada pra quem já tem conta, trocando o sheet em vez de empilhar (#478)', async () => {
    const { getByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

    await act(async () => {
      fireEvent.press(getByTestId('signup-has-account'));
    });

    // `replace` e não `push`: são duas respostas à MESMA pergunta, não dois passos. Empilhar
    // deixaria o cadastro atrás do login, e o "voltar" de quem só errou de porta o devolveria ao
    // formulário errado. A asserção olha a LISTA inteira justamente para pegar um `push` extra.
    expect(routerReplaceCalls).toEqual(['/sign-in']);
  });

  // O passo do código é o único lugar onde a entrada NÃO cabe: ali o tutor já tem um cadastro em
  // curso, com e-mail enviado, e oferecer login é oferecer que ele abandone o que começou.
  it('a entrada some no passo do código — não se oferece login a quem já está cadastrando', async () => {
    const { getByTestId, queryByTestId } = await render(<SignUpSheet onSuccess={jest.fn()} />);

    // controle positivo: ela existe no passo do formulário
    expect(queryByTestId('signup-has-account')).toBeTruthy();

    await fillForm(getByTestId);
    await waitFor(() => expect(queryByTestId('signup-code-input')).toBeTruthy());

    expect(queryByTestId('signup-has-account')).toBeNull();
  });

  // #574 PELA PORTA DO TECLADO — espelho da cerca do `SignInSheet.test.tsx`, e pelo mesmo motivo:
  // a detente `[0.75, 1]` não tira o CTA de baixo do teclado sozinha, quem o mantém alcançável é o
  // conteúdo rolar (`automaticallyAdjustKeyboardInsets` é o que dá ao ScrollView o que rolar). A
  // asserção de descendência pega o conserto errado: rodapé pendurado FORA da casca que rola.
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

  // #534: mesma entrada nativa com a Apple do SignInSheet, espelhada aqui — só no passo do
  // formulário e só no iOS (o hook é um módulo `.ios`; nas outras plataformas o Clerk expõe um
  // stub que lança).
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

    // Mesma medição do `SignInSheet.test.tsx`: o `useSignInWithApple.ios.js` instalado engole
    // `ERR_REQUEST_CANCELED` por dentro e resolve com `createdSessionId: null`, sem exceção.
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
