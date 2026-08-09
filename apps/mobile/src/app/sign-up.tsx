import { router } from 'expo-router';

import { SignUpSheet } from '@/auth/SignUpSheet';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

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
