import type { CreatePetProfile, PetProfile, UpdatePetProfile } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { queryKeys } from '@/lib/queryClient';

const CACHE_PREFIX = 'nino-pet-profile-v1';

export const petProfileKeys = {
  all: () => [...queryKeys.all, 'pet-profile'] as const,
  current: (userId: string) => [...petProfileKeys.all(), userId] as const,
  detail: (userId: string, petId: string) => [...petProfileKeys.all(), userId, petId] as const,
};

function stripAvatarUri(pet: PetProfile): PetProfile {
  return { ...pet, avatarUri: null };
}

async function readCachedProfile(userId: string): Promise<PetProfile | null> {
  try {
    const value = await AsyncStorage.getItem(`${CACHE_PREFIX}:${userId}`);
    return value ? (JSON.parse(value) as PetProfile) : null;
  } catch {
    return null;
  }
}

async function cacheProfile(userId: string, pet: PetProfile | null): Promise<void> {
  try {
    const key = `${CACHE_PREFIX}:${userId}`;
    if (pet) await AsyncStorage.setItem(key, JSON.stringify(stripAvatarUri(pet)));
    else await AsyncStorage.removeItem(key);
  } catch {
  }
}

async function cacheProfileDetail(userId: string, pet: PetProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(
      `${CACHE_PREFIX}:${userId}:${pet.id}`,
      JSON.stringify(stripAvatarUri(pet))
    );
  } catch {
  }
}

export function usePetProfile() {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: petProfileKeys.current(userId ?? 'anonymous'),
    enabled: Boolean(userId),
    queryFn: async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const pets = await apiRequest<PetProfile[]>('/pets', token);
        const current = pets[0] ?? null;
        await cacheProfile(userId!, current);
        return current;
      } catch (error) {
        const cached = await readCachedProfile(userId!);
        if (cached) return cached;
        throw error;
      }
    },
  });
}

export function usePetProfileById(petId: string) {
  const { user, getToken } = useAuth();
  const userId = user?.id;
  const key = `${CACHE_PREFIX}:${userId}:${petId}`;
  return useQuery({
    queryKey: petProfileKeys.detail(userId ?? 'anonymous', petId),
    enabled: Boolean(userId && petId),
    queryFn: async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const pet = await apiRequest<PetProfile>(`/pets/${petId}`, token);
        await AsyncStorage.setItem(key, JSON.stringify(stripAvatarUri(pet)));
        return pet;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(key);
        if (cached) return JSON.parse(cached) as PetProfile;
        throw error;
      }
    },
  });
}

export function useCreatePetProfile() {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePetProfile) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<PetProfile>('/pets', token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    onSuccess: async (pet) => {
      client.setQueryData(petProfileKeys.current(user!.id), pet);
      client.setQueryData(petProfileKeys.detail(user!.id, pet.id), pet);
      await cacheProfile(user!.id, pet);
      await cacheProfileDetail(user!.id, pet);
      track('pet_profile_created', { pet_id: pet.id, user_id: user!.id, species: pet.species });
    },
  });
}

export function useUpdatePetProfile() {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdatePetProfile }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<PetProfile>(`/pets/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
    },
    onSuccess: async (pet) => {
      client.setQueryData(petProfileKeys.current(user!.id), pet);
      client.setQueryData(petProfileKeys.detail(user!.id, pet.id), pet);
      await cacheProfile(user!.id, pet);
      await cacheProfileDetail(user!.id, pet);
    },
    onError: (error) => {
      track('pet_profile_update_failed', {
        user_id: user?.id ?? null,
        reason: error instanceof Error ? error.message : 'unknown',
      });
    },
  });
}
