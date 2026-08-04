import { getApp } from '@react-native-firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
  type AppCheck,
  type ReactNativeFirebaseAppCheckProviderOptionsMap,
} from '@react-native-firebase/app-check';
import Constants from 'expo-constants';

export const APP_CHECK_ATTESTATION_ERROR = 'app-check/attestation-failed' as const;

export class AppCheckAttestationError extends Error {
  readonly code = APP_CHECK_ATTESTATION_ERROR;

  constructor(cause?: unknown) {
    super('App Check attestation failed', { cause });
    this.name = 'AppCheckAttestationError';
  }
}

export function isAppCheckAttestationError(error: unknown): boolean {
  return (
    error instanceof AppCheckAttestationError ||
    (typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === APP_CHECK_ATTESTATION_ERROR)
  );
}

let appCheckInitialization: Promise<AppCheck> | null = null;

export function appCheckProviderOptions(
  isDevelopment: boolean,
  debugToken?: string,
): ReactNativeFirebaseAppCheckProviderOptionsMap {
  return {
    apple: {
      provider: isDevelopment ? 'debug' : 'appAttestWithDeviceCheckFallback',
      ...(isDevelopment && debugToken ? { debugToken } : {}),
    },
    android: {
      provider: isDevelopment ? 'debug' : 'playIntegrity',
      ...(isDevelopment && debugToken ? { debugToken } : {}),
    },
  };
}

export function initializeNinoAppCheck(): Promise<AppCheck> {
  if (appCheckInitialization) return appCheckInitialization;

  // A async IIFE converte também throws síncronos de getApp/provider.configure em rejeição.
  // Assim o bootstrap consegue anexar .catch e um build sem plist nunca derruba o app inteiro.
  appCheckInitialization = (async () => {
    const debugToken = Constants.expoConfig?.extra?.firebaseAppCheckDebugToken as string | undefined;
    const provider = new ReactNativeFirebaseAppCheckProvider();
    provider.configure(appCheckProviderOptions(__DEV__, debugToken));

    return initializeAppCheck(getApp(), {
      provider,
      isTokenAutoRefreshEnabled: true,
    });
  })().catch((error: unknown) => {
    // Init pode falhar transitoriamente (ex.: cold start offline). Não cachear a rejeição:
    // a próxima mutação deve poder reinicializar sem exigir que o usuário mate o app.
    appCheckInitialization = null;
    throw new AppCheckAttestationError(error);
  });

  return appCheckInitialization;
}

export async function getAppCheckToken(): Promise<string> {
  try {
    const result = await getToken(await initializeNinoAppCheck());
    if (!result.token) throw new Error('empty App Check token');
    return result.token;
  } catch (error) {
    if (isAppCheckAttestationError(error)) throw error;
    throw new AppCheckAttestationError(error);
  }
}
