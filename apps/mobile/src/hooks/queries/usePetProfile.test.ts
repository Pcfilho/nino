import type { PetProfile } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

const mockApiRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, getToken: jest.fn(async () => 'token-1') }),
}));

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));

import {
  useCreatePetProfile,
  usePetProfile,
  usePetProfileById,
  useUpdatePetProfile,
} from './usePetProfile';

const SIGNED_AVATAR =
  'https://storage.googleapis.com/nino/pet-1/avatar.png?X-Goog-Signature=expira-em-1h';

function pet(overrides: Partial<PetProfile> = {}): PetProfile {
  return {
    id: 'pet-1',
    name: 'Bidu',
    species: 'dog',
    sizeCategory: null,
    breed: null,
    baseColor: null,
    birthdate: null,
    birthdateIsEstimated: false,
    sex: null,
    neutered: null,
    photoUri: null,
    avatarUri: SIGNED_AVATAR,
    createdAt: '2026-07-20T00:00:00.000Z',
    updatedAt: '2026-07-20T00:00:00.000Z',
    ...overrides,
  };
}

function createTestClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

describe('usePetProfile — a URL assinada não sobrevive à sessão (#526)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockApiRequest.mockReset();
  });

  it('grava o cache L1 sem a URL assinada do retrato', async () => {
    mockApiRequest.mockResolvedValue([pet()]);
    const client = createTestClient();

    const { result, unmount } = await renderHook(() => usePetProfile(), {
      wrapper: createWrapper(client),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const raw = await AsyncStorage.getItem('nino-pet-profile-v1:user-1');
    const cached = JSON.parse(raw!) as PetProfile;
    expect(cached.avatarUri).toBeNull();
    expect(cached.name).toBe('Bidu');

    await act(async () => unmount());
    client.clear();
  });

  it('no fallback offline, devolve o placeholder — nunca a assinatura vencida', async () => {
    mockApiRequest.mockResolvedValueOnce([pet()]);
    const firstClient = createTestClient();
    const first = await renderHook(() => usePetProfile(), { wrapper: createWrapper(firstClient) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    await act(async () => first.unmount());
    firstClient.clear();

    mockApiRequest.mockRejectedValueOnce(new Error('network unreachable'));
    const secondClient = createTestClient();
    const second = await renderHook(() => usePetProfile(), {
      wrapper: createWrapper(secondClient),
    });
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));

    expect(second.result.current.data?.avatarUri).toBeNull();
    expect(second.result.current.data?.name).toBe('Bidu');

    await act(async () => second.unmount());
    secondClient.clear();
  });

  it('usePetProfileById também grava o cache por pet sem a URL assinada', async () => {
    mockApiRequest.mockResolvedValue(pet());
    const client = createTestClient();

    const { result, unmount } = await renderHook(() => usePetProfileById('pet-1'), {
      wrapper: createWrapper(client),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const raw = await AsyncStorage.getItem('nino-pet-profile-v1:user-1:pet-1');
    const cached = JSON.parse(raw!) as PetProfile;
    expect(cached.avatarUri).toBeNull();

    await act(async () => unmount());
    client.clear();
  });

  it('criar o perfil não deixa a URL assinada vazar pro disco (cache geral + por pet)', async () => {
    mockApiRequest.mockResolvedValueOnce(pet());
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useCreatePetProfile(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({
        name: 'Bidu',
        species: 'dog',
        sizeCategory: null,
        breed: null,
        baseColor: null,
        birthdate: null,
        birthdateIsEstimated: false,
        sex: null,
        neutered: null,
        photoUri: null,
        avatarUri: null,
      });
    });

    expect(
      JSON.parse((await AsyncStorage.getItem('nino-pet-profile-v1:user-1'))!).avatarUri
    ).toBeNull();
    expect(
      JSON.parse((await AsyncStorage.getItem('nino-pet-profile-v1:user-1:pet-1'))!).avatarUri
    ).toBeNull();

    await act(async () => unmount());
    client.clear();
  });

  it('atualizar o perfil (ex.: 2ª tentativa guiada gerando um avatar novo) também não persiste a URL', async () => {
    mockApiRequest.mockResolvedValueOnce(pet({ avatarUri: SIGNED_AVATAR + '-nova' }));
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useUpdatePetProfile(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ id: 'pet-1', input: { name: 'Bidu' } });
    });

    expect(
      JSON.parse((await AsyncStorage.getItem('nino-pet-profile-v1:user-1'))!).avatarUri
    ).toBeNull();
    expect(
      JSON.parse((await AsyncStorage.getItem('nino-pet-profile-v1:user-1:pet-1'))!).avatarUri
    ).toBeNull();

    await act(async () => unmount());
    client.clear();
  });
});
