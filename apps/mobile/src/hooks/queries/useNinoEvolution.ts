import type { NinoEvolution } from '@nino/shared';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';

export const ninoEvolutionKeys = {
  all: () => [...queryKeys.all, 'ninoEvolution'] as const,
  detail: (userId: string, petId: string) => [...ninoEvolutionKeys.all(), userId, petId] as const,
};

export function useNinoEvolution(petId: string) {
  const { user, getToken } = useAuth();
  return useQuery({
    queryKey: ninoEvolutionKeys.detail(user?.id ?? 'anonymous', petId),
    enabled: Boolean(user && petId),
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<NinoEvolution>(`/pets/${petId}/nino-evolution`, token);
    },
  });
}
