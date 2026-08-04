// ============================================================================================
// #478 · A CERCA MAIS CARA DESTA ISSUE: **entrar não é cadastrar**.
//
// `useSheetReturnStore.completeSignUp()` é um sinal GLOBAL e pegajoso. Quem o liga está dizendo
// ao fluxo subjacente "acabei de criar uma conta" — e o que roda em cima disso é o passo
// pós-cadastro do funil: amarrar a sessão anônima à conta e SEMEAR UM PET (#341 em
// `app/capture.tsx`, #439 em `app/anon-home.tsx`).
//
// Ligar esse sinal na ENTRADA seria o pior defeito possível nesta issue, e ele é silencioso: o
// tutor que voltou justamente para reencontrar o pet dele ganharia um pet NOVO, vazio, ao lado do
// que ele já tem no servidor. Nada quebra, nada falha, nenhum erro aparece na tela.
//
// A rota faz a coisa certa por OMISSÃO (ela simplesmente não chama `completeSignUp`), e cerca
// contra omissão é exatamente o tipo que ninguém escreve — até o dia em que alguém "padroniza" as
// duas rotas de auth copiando o `onSuccess` de uma para a outra.
//
// ESCOPO DESTE ARQUIVO: só a FIAÇÃO da rota — o que ela faz quando o sheet avisa que deu certo.
// O comportamento do sheet (senha, status incompleto, finalize, erros) é fencedo em
// `auth/SignInSheet.test.tsx`, com o Clerk mockado lá. Por isso o sheet é substituído aqui por um
// disparador burro: renderizar o formulário inteiro só para chegar ao `onSuccess` faria este
// teste falhar por motivos que não são os dele.
// ============================================================================================
// As chamadas de `router.replace` são registradas num array pendurado no `globalThis`, e não numa
// `jest.fn()` do escopo do arquivo. O motivo é medido, não estilo: o registro de módulos do Jest
// é reavaliado entre testes, a fábrica deste mock roda mais de uma vez, e as instâncias resultantes
// NÃO compartilham a mesma `jest.fn()` — o `router` que a rota capturou no import é outro objeto
// que o `require('expo-router')` do teste devolve. Espionar por identidade dá zero chamadas com o
// código correto, que é falso vermelho. O `globalThis` é o único ponto que as duas instâncias
// enxergam igual.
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
    // CONTROLE POSITIVO do sinal: se este teste não estivesse olhando o store de verdade (mock,
    // reset errado, import trocado), `signUpCompleted` seria `false` por acidente e a asserção
    // principal passaria sem provar nada. Ligar e desligar prova que ele é observável daqui.
    //
    // Sem `act()` de propósito: não há componente montado neste ponto, então o `act` não teria o
    // que sincronizar — e um `act` SÍNCRONO aqui abre um escopo que se sobrepõe ao do `render`
    // seguinte ("interleaving multiple act calls"), quebrando os testes de baixo do arquivo com
    // árvore vazia. Mesma armadilha registrada no cabeçalho de `capture.test.tsx`, e ela custou
    // uma depuração nesta issue.
    useSheetReturnStore.getState().completeSignUp();
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(true);
    useSheetReturnStore.getState().consumeSignUpCompletion();
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);

    const { getByTestId } = await render(<SignInRoute />);
    await act(async () => {
      fireEvent.press(getByTestId('fake-signin-success'));
    });

    // O sucesso foi processado pela rota...
    expect(routerReplaceCalls).toEqual(['/']);
    // ...e o sinal de CADASTRO continua desligado. É esta linha que impede o segundo pet.
    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);
  });

  // O destino também é cerca: `app/index.tsx` é o portão canônico e sabe coisas que o sheet não
  // sabe (tem pet? tem cartoon no device? é órfão de perfil?). Cravar `/daily-digest` aqui seria
  // uma segunda cópia dessa decisão, que envelhece separada da primeira — e quebraria justamente
  // no caso desta issue, o tutor que entra antes de ter pet semeado.
  it('o destino é o portão `/`, uma vez só, e não uma rota cravada', async () => {
    const { getByTestId } = await render(<SignInRoute />);
    await act(async () => {
      fireEvent.press(getByTestId('fake-signin-success'));
    });

    expect(routerReplaceCalls).toEqual(['/']);
  });
});
