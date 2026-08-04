import { ANON_SESSION_HEADER } from '@nino/shared';

interface RequestWithHeaders {
  headers?: Record<string, string | string[] | undefined>;
}

/**
 * Puxa SÓ o `anon_session_id` do header pro log (#403) — nunca o objeto de headers inteiro.
 * `req.headers` de verdade carrega Authorization e outros dados que a trava de privacidade da
 * issue proíbe de logar; um `customProps` ingênuo (`(req) => req.headers`) vazaria tudo pro
 * Cloud Run junto. Node normaliza nomes de header pra minúsculo, então a chave de busca já vem
 * no formato de `ANON_SESSION_HEADER`.
 */
export function anonSessionIdLogProps(req: RequestWithHeaders): { anonSessionId?: string } {
  const raw = req.headers?.[ANON_SESSION_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.length > 0 ? { anonSessionId: value } : {};
}
