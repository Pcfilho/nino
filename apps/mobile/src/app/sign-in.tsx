import { router } from 'expo-router';

import { SignInSheet } from '@/auth/SignInSheet';

export default function SignInRoute() {
  return <SignInSheet onSuccess={() => router.replace('/')} />;
}
