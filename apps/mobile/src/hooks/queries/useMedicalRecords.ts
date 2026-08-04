import type {
  CreateMedicalRecordInput,
  MedicalRecord,
  UpdateMedicalRecord,
} from '@nino/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { apiRequest } from '@/lib/api';
import { track } from '@/lib/analytics';
import { queryKeys } from '@/lib/queryClient';

export const medicalRecordKeys = {
  all: () => [...queryKeys.all, 'medical-records'] as const,
  list: (userId: string, petId: string) =>
    [...medicalRecordKeys.all(), userId, petId] as const,
};

function useMedicalRecordContext(petId: string) {
  const auth = useAuth();
  const client = useQueryClient();
  const invalidate = () =>
    client.invalidateQueries({
      queryKey: medicalRecordKeys.list(auth.user!.id, petId),
    });
  return { ...auth, client, invalidate };
}

export function useMedicalRecords(petId: string) {
  const { user, getToken } = useAuth();
  return useQuery({
    queryKey: medicalRecordKeys.list(user?.id ?? 'anonymous', petId),
    enabled: Boolean(user && petId),
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<MedicalRecord[]>(`/pets/${petId}/medical-records`, token);
    },
  });
}

export function useCreateMedicalRecord(petId: string) {
  const { user, getToken, invalidate } = useMedicalRecordContext(petId);
  return useMutation({
    mutationFn: async (input: CreateMedicalRecordInput) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<MedicalRecord>(`/pets/${petId}/medical-records`, token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    onSuccess: (row) => {
      track('medical_record_saved', {
        type: row.type,
        attachmentCount: row.attachments.length,
      });
      void invalidate();
    },
  });
}

export function useUpdateMedicalRecord(petId: string) {
  const { user, getToken, invalidate } = useMedicalRecordContext(petId);
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateMedicalRecord }) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      return apiRequest<MedicalRecord>(`/pets/${petId}/medical-records/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
    },
    onSuccess: (row) => {
      track('medical_record_saved', {
        type: row.type,
        attachmentCount: row.attachments.length,
      });
      void invalidate();
    },
  });
}

export function useDeleteMedicalRecord(petId: string) {
  const { user, getToken, invalidate } = useMedicalRecordContext(petId);
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('authenticated user required');
      const token = await getToken();
      if (!token) throw new Error('authenticated user required');
      await apiRequest<void>(`/pets/${petId}/medical-records/${id}`, token, {
        method: 'DELETE',
      });
    },
    onSuccess: () => void invalidate(),
  });
}
