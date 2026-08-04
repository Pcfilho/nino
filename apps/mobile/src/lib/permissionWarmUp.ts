import AsyncStorage from '@react-native-async-storage/async-storage';

export type PermissionWarmUpKind = 'camera' | 'photoLibrary' | 'notifications';

// "Uma vez por instalação, por tipo de permissão" (#17) — mesmo padrão de cache em módulo do
// reviewPrompt.ts, mas chaveado por `kind` (cada permissão tem seu próprio warm-up e não deve
// repetir depois da primeira vez, aceito ou adiado).
const KEY_PREFIX = 'nino_permission_warmup_seen_v1';

const cache = new Map<PermissionWarmUpKind, boolean>();

export async function hasSeenPermissionWarmUp(kind: PermissionWarmUpKind): Promise<boolean> {
  const cached = cache.get(kind);
  if (cached !== undefined) return cached;

  let seen = false;
  try {
    seen = (await AsyncStorage.getItem(`${KEY_PREFIX}:${kind}`)) === 'true';
  } catch {
    seen = false;
  }
  cache.set(kind, seen);
  return seen;
}

export async function markSeenPermissionWarmUp(kind: PermissionWarmUpKind): Promise<void> {
  cache.set(kind, true);
  try {
    await AsyncStorage.setItem(`${KEY_PREFIX}:${kind}`, 'true');
  } catch {
    // Best-effort: se a escrita falhar, arriscamos mostrar o warm-up de novo numa sessão futura.
  }
}
