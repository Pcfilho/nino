import type { DailyDigest } from '@nino/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';

const CACHE = 'nino-daily-digest-v1';
export const dailyDigestKeys = {
  all: () => [...queryKeys.all, 'dailyDigest'] as const,
  detail: (userId: string, petId: string, date: string) =>
    [...dailyDigestKeys.all(), userId, petId, date] as const,
};

export function useDailyDigest(petId: string, date: string) {
  const { user, getToken } = useAuth();
  return useQuery({
    queryKey: dailyDigestKeys.detail(user?.id ?? 'anonymous', petId, date),
    enabled: Boolean(user && petId),
    queryFn: async () => {
      const key = `${CACHE}:${user!.id}:${petId}:${date}`;
      try {
        const token = await getToken();
        if (!token) throw new Error('authenticated user required');
        const digest = await apiRequest<DailyDigest>(
          `/pets/${petId}/daily-digest?date=${date}&timezoneOffsetMinutes=${new Date().getTimezoneOffset()}`,
          token
        );
        await AsyncStorage.setItem(key, JSON.stringify(digest));
        return digest;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        const cached = await AsyncStorage.getItem(key);
        if (cached) return JSON.parse(cached) as DailyDigest;
        throw error;
      }
    },
  });
}
