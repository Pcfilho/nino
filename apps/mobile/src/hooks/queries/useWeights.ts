import type { CreateWeightEntryInput, UpdateWeightEntry, WeightEntry } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { queryKeys } from '@/lib/queryClient';

const CACHE = 'nino-weights-v1';
export const weightKeys = {
  all: () => [...queryKeys.all, 'weights'] as const,
  list: (userId: string, petId: string) => [...weightKeys.all(), userId, petId] as const,
};
const cacheKey = (userId: string, petId: string) => `${CACHE}:${userId}:${petId}`;

export function useWeights(petId: string) {
  const { user, getToken } = useAuth();
  return useQuery({
    queryKey: weightKeys.list(user?.id ?? 'anonymous', petId),
    enabled: Boolean(user && petId),
    queryFn: async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const rows = await apiRequest<WeightEntry[]>(`/pets/${petId}/weights`, token);
        await AsyncStorage.setItem(cacheKey(user!.id, petId), JSON.stringify(rows));
        return rows;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(cacheKey(user!.id, petId));
        if (cached) return JSON.parse(cached) as WeightEntry[];
        throw error;
      }
    },
  });
}

export function useCreateWeight(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateWeightEntryInput) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<WeightEntry>(`/pets/${petId}/weights`, token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    onSuccess: (row) => {
      track('weight_logged', { pet_id: petId, weight_id: row.id, user_id: user!.id });
      void client.invalidateQueries({ queryKey: weightKeys.list(user!.id, petId) });
    },
  });
}

export function useUpdateWeight(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateWeightEntry }) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<WeightEntry>(`/pets/${petId}/weights/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: weightKeys.list(user!.id, petId) }),
  });
}

export function useDeleteWeight(petId: string) {
  const { user, getToken } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      await apiRequest(`/pets/${petId}/weights/${id}`, token, { method: 'DELETE' });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: weightKeys.list(user!.id, petId) }),
  });
}
