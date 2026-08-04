import { router } from 'expo-router';

import { SignUpSheet } from '@/auth/SignUpSheet';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

// #574: `presentation`/detentes desta rota moraram aqui até esta correção — mesmo defeito do #508
// (a tela nasce card de tela cheia antes da opção chegar), só que a cerca não cobria `src/app/`
// para pegá-lo. Agora vivem no <Stack.Screen> de `_layout.tsx`.
export default function SignUpRoute() {
  const completeSignUp = useSheetReturnStore((state) => state.completeSignUp);

  return (
    <SignUpSheet
      onSuccess={() => {
        completeSignUp();
        router.back();
      }}
    />
  );
}
