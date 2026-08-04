jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
}));
jest.mock('@react-native-firebase/app-check', () => ({
  ReactNativeFirebaseAppCheckProvider: jest.fn(() => ({ configure: jest.fn() })),
  initializeAppCheck: jest.fn(async () => ({ app: { name: '[DEFAULT]' } })),
  getToken: jest.fn(async () => ({ token: 'attested-token' })),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { firebaseAppCheckDebugToken: 'debug-token-local' } } },
}));

import { getApp } from '@react-native-firebase/app';
import {
  getToken as nativeGetToken,
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
} from '@react-native-firebase/app-check';

import {
  APP_CHECK_ATTESTATION_ERROR,
  appCheckProviderOptions,
  getAppCheckToken,
  initializeNinoAppCheck,
  isAppCheckAttestationError,
} from './appCheck';

const mockGetApp = jest.mocked(getApp);
const mockInitializeAppCheck = jest.mocked(initializeAppCheck);
const mockNativeGetToken = jest.mocked(nativeGetToken);
const MockProvider = jest.mocked(ReactNativeFirebaseAppCheckProvider);

describe('App Check mobile', () => {
  afterEach(() => {
    mockNativeGetToken.mockReset();
    mockNativeGetToken.mockResolvedValue({ token: 'attested-token' });
  });

  it('converte throw síncrono, descarta init rejeitada e memoiza somente o sucesso', async () => {
    mockGetApp.mockImplementationOnce(() => {
      throw new Error('default Firebase app unavailable');
    });
    mockInitializeAppCheck.mockRejectedValueOnce(new Error('cold start offline'));

    await expect(initializeNinoAppCheck()).rejects.toMatchObject({
      code: APP_CHECK_ATTESTATION_ERROR,
    });
    await expect(getAppCheckToken()).rejects.toMatchObject({
      code: APP_CHECK_ATTESTATION_ERROR,
    });
    await expect(getAppCheckToken()).resolves.toBe('attested-token');
    await initializeNinoAppCheck();

    const provider = MockProvider.mock.results[2]?.value;
    expect(provider.configure).toHaveBeenCalledWith({
      apple: { provider: 'debug', debugToken: 'debug-token-local' },
      android: { provider: 'debug', debugToken: 'debug-token-local' },
    });
    expect(mockInitializeAppCheck).toHaveBeenCalledTimes(2);
    expect(mockInitializeAppCheck).toHaveBeenLastCalledWith(mockGetApp.mock.results[2]?.value, {
      provider,
      isTokenAutoRefreshEnabled: true,
    });
    expect(mockNativeGetToken).toHaveBeenCalledWith(await mockInitializeAppCheck.mock.results[1]?.value);
  });

  it('usa App Attest com fallback DeviceCheck em release e não inclui token debug', () => {
    expect(appCheckProviderOptions(false, 'must-not-leak')).toEqual({
      apple: { provider: 'appAttestWithDeviceCheckFallback' },
      android: { provider: 'playIntegrity' },
    });
  });

  it('normaliza falha ao obter token como erro de attestation', async () => {
    mockNativeGetToken.mockRejectedValueOnce(new Error('native attestation unavailable'));

    await expect(getAppCheckToken()).rejects.toMatchObject({ code: APP_CHECK_ATTESTATION_ERROR });
    await expect(getAppCheckToken()).resolves.toBe('attested-token');
    expect(isAppCheckAttestationError({ code: APP_CHECK_ATTESTATION_ERROR })).toBe(true);
  });
});
