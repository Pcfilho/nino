import * as SecureStore from 'expo-secure-store';
import { genId } from '@nino/shared';

const ANON_SESSION_ID_KEY = 'nino_anon_session_id';

let cached: string | null = null;

export async function getAnonSessionId(): Promise<string> {
  if (cached) return cached;

  const existing = await SecureStore.getItemAsync(ANON_SESSION_ID_KEY);
  if (existing) {
    cached = existing;
    return existing;
  }

  const id = genId();
  await SecureStore.setItemAsync(ANON_SESSION_ID_KEY, id);
  cached = id;
  return id;
}
