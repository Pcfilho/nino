import AsyncStorage from '@react-native-async-storage/async-storage';

const REVIEW_PROMPTED_KEY = 'nino_review_prompted_v1';

let cached: boolean | null = null;

export async function hasPromptedForReview(): Promise<boolean> {
  if (cached !== null) return cached;
  try {
    cached = (await AsyncStorage.getItem(REVIEW_PROMPTED_KEY)) === 'true';
  } catch {
    cached = false;
  }
  return cached;
}

export async function markPromptedForReview(): Promise<void> {
  cached = true;
  try {
    await AsyncStorage.setItem(REVIEW_PROMPTED_KEY, 'true');
  } catch {
  }
}
