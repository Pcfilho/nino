import { ANON_SESSION_HEADER } from '@nino/shared';

import { getAnonSessionId } from './anonSession';

export const API_ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'http://localhost:8080';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(`API request failed (${status})`);
  }
}

export async function apiRequest<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const anonSessionId = await getAnonSessionId().catch(() => null);
  const response = await fetch(`${API_ORIGIN}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(anonSessionId ? { [ANON_SESSION_HEADER]: anonSessionId } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new ApiRequestError(response.status, body);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
