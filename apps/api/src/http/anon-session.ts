import { ANON_SESSION_HEADER } from '@nino/shared';

interface RequestWithHeaders {
  headers?: Record<string, string | string[] | undefined>;
}

export function anonSessionIdLogProps(req: RequestWithHeaders): { anonSessionId?: string } {
  const raw = req.headers?.[ANON_SESSION_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.length > 0 ? { anonSessionId: value } : {};
}
