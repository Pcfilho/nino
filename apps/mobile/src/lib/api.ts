import { ANON_SESSION_HEADER } from '@nino/shared';

import { getAnonSessionId } from './anonSession';

export const API_ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'http://localhost:8080';

export class ApiRequestError extends Error {
  // `body` carrega o JSON de erro já parseado (ex.: { code, limit, resetAt } do Dr. Pet, #203) —
  // sem isso, chamadores não conseguem distinguir códigos estruturados que dividem o mesmo
  // status HTTP (várias respostas 429 do chat, por exemplo).
  constructor(
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(`API request failed (${status})`);
  }
}

export async function apiRequest<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  // #403: mesma anon_session_id que já vira tag no Sentry e viaja pro PostHog — sem ela aqui, a
  // sessão do device do Paulo para no cliente e o log do Cloud Run fica sem como se costurar de
  // volta. Falha lendo o Keychain não pode derrubar uma chamada real (best-effort, como o resto
  // da telemetria) — cai pro fetch sem o header.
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
