import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000, retry: 2 },
  },
});

export const queryKeys = {
  all: ['app'] as const,
  example: {
    all: () => [...queryKeys.all, 'example'] as const,
    list: (params?: Record<string, unknown>) =>
      [...queryKeys.example.all(), 'list', params ?? {}] as const,
    detail: (id: string) => [...queryKeys.example.all(), 'detail', id] as const,
  },
  generation: {
    job: (id: string) => [...queryKeys.all, 'generation', 'job', id] as const,
  },
};
