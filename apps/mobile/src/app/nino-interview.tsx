import { Redirect } from 'expo-router';

import { sessionGateFallback, useSessionGate } from '@/auth/useSessionGate';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { NinoInterviewScreen } from '@/screens/NinoInterview';

export default function NinoInterviewRoute() {
  const gate = useSessionGate();
  const profile = usePetProfile();

  if (gate.status !== 'allowed') return sessionGateFallback(gate);

  if (profile.isSuccess && !profile.data) return <Redirect href="/" />;

  return <NinoInterviewScreen />;
}
