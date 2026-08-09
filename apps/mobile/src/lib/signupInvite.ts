import AsyncStorage from '@react-native-async-storage/async-storage';


const DISMISSED_KEY = 'nino_signup_invite_dismissed_v1';

export async function isSignupInviteDismissed(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DISMISSED_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function dismissSignupInvite(): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_KEY, '1');
  } catch {
  }
}

export async function resetSignupInvite(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DISMISSED_KEY);
  } catch {
  }
}
