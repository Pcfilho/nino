import type { PetHealthExportLink } from '@nino/shared';
import { useMutation } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';

export function useCreatePetHealthExport(petId: string) {
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<PetHealthExportLink>(`/pets/${petId}/health-export`, token, {
        method: 'POST',
        body: JSON.stringify({ expiresInDays: 7 }),
      });
    },
  });
}

export function useRevokePetHealthExport(petId: string) {
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: async (linkId: string) => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      await apiRequest<void>(`/pets/${petId}/health-export/${linkId}`, token, {
        method: 'DELETE',
      });
    },
  });
}
