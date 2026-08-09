const routerReplaceCalls: string[] = ((globalThis as Record<string, unknown>)
  .__ninoSignInReplaceCalls ??= []) as string[];
jest.mock('expo-router', () => {
  const calls = ((globalThis as Record<string, unknown>).__ninoSignInReplaceCalls ??=
    []) as string[];
  function Stack() {
    return null;
  }
  Stack.Screen = function StackScreen() {
    return null;
  };
  return {
    router: { replace: (href: string) => calls.push(href), back: () => {}, push: () => {} },
    Stack,
  };
});

jest.mock('@/auth/SignInSheet', () => {
  const { Pressable, Text } = require('react-native');
  return {
    SignInSheet: ({ onSuccess }: { onSuccess: () => void }) => (
      <Pressable testID="fake-signin-success" onPress={onSuccess}>
        <Text>ok</Text>
      </Pressable>
    ),
  };
});

import { act, fireEvent, render } from '@testing-library/react-native';

import SignInRoute from '@/app/sign-in';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

describe('entrar não dispara o passo pós-cadastro (#478)', () => {
  beforeEach(() => {
    routerReplaceCalls.length = 0;
    useSheetReturnStore.setState({ signUpCompleted: false });
  });

  it('login bem-sucedido NÃO liga o sinal que semeia pet, e devolve o tutor ao portão', async () => {
    useSheetReturnStore.getState().completeSignUp();
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(true);
    useSheetReturnStore.getState().consumeSignUpCompletion();
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);

    const { getByTestId } = await render(<SignInRoute />);
    await act(async () => {
      fireEvent.press(getByTestId('fake-signin-success'));
    });

    expect(routerReplaceCalls).toEqual(['/']);
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);
  });

  it('o destino é o portão `/`, uma vez só, e não uma rota cravada', async () => {
    const { getByTestId } = await render(<SignInRoute />);
    await act(async () => {
      fireEvent.press(getByTestId('fake-signin-success'));
    });

    expect(routerReplaceCalls).toEqual(['/']);
  });
});
