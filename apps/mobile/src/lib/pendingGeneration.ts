import AsyncStorage from '@react-native-async-storage/async-storage';


export interface PendingGeneration {
  jobId: string;
  startedAt: string;
}

const PENDING_KEY = 'nino_pending_generation_v1';

const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export async function markGenerationPending(jobId: string): Promise<void> {
  if (!jobId) return;
  try {
    const current = await getPendingGeneration();
    if (current?.jobId === jobId) return;
    const pending: PendingGeneration = { jobId, startedAt: new Date().toISOString() };
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
  }
}

export async function getPendingGeneration(): Promise<PendingGeneration | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.jobId !== 'string' || record.jobId.length === 0) return null;
    const startedAt =
      typeof record.startedAt === 'string' ? record.startedAt : new Date(0).toISOString();
    const age = Date.now() - Date.parse(startedAt);
    if (!Number.isNaN(age) && age > PENDING_MAX_AGE_MS) {
      await clearPendingGeneration();
      return null;
    }
    return { jobId: record.jobId, startedAt };
  } catch {
    return null;
  }
}

export async function clearPendingGeneration(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
  }
}
