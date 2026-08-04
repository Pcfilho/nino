import { router } from 'expo-router';

import { SignInSheet } from '@/auth/SignInSheet';

// #478: rota irmã de `/sign-up`, com as MESMAS opções de formSheet — o tutor não deve perceber
// que trocou de tela, só que trocou de pergunta.
//
// Por que o sucesso vai para `/` e não para uma rota escolhida aqui: `app/index.tsx` já é o portão
// canônico do app, e ele sabe coisas que este sheet não sabe (tem pet? tem cartoon no device? é
// órfão de perfil?). Cravar um destino aqui seria uma segunda cópia dessa decisão, que envelhece
// separada da primeira. `replace` e não `push` porque o sheet não pode ficar na pilha atrás da
// casa do tutor.
//
// E o que ele deliberadamente NÃO faz: chamar `completeSignUp()` do `useSheetReturnStore`. Aquele
// sinal existe para o passo pós-CADASTRO (amarrar a sessão anônima à conta e semear o pet, #341 /
// #439). Quem ENTRA já tem pet no servidor — disparar o seed aqui criaria um segundo pet para
// quem voltou justamente para achar o dele.
// #574: `presentation`/detentes desta rota moraram aqui até esta correção — mesmo defeito do #508
// (a tela nasce card de tela cheia antes da opção chegar), só que a cerca não cobria `src/app/`
// para pegá-lo. Agora vivem no <Stack.Screen> de `_layout.tsx`.
export default function SignInRoute() {
  return <SignInSheet onSuccess={() => router.replace('/')} />;
}
