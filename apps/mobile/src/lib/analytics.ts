import PostHog from 'posthog-react-native';

import { getAnonSessionId } from './anonSession';

let client: PostHog | null = null;

/** Inicializa o PostHog lendo a chave de env. No-op (client = null) se não houver chave. */
export function initAnalytics(): PostHog | null {
  const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
  if (!key) return null;
  const host = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';
  try {
    client = new PostHog(key, { host });
  } catch {
    client = null;
  }
  return client;
}

/**
 * Propriedades aceitas pelo PostHog (mapa JSON-serializável). Derivamos do próprio
 * client para acompanhar a tipagem do SDK sem importar tipos internos. A API pública
 * aceita `Record<string, unknown>` (conveniência) e fazemos o estreitamento aqui — os
 * valores são serializados para JSON em runtime, então o cast é seguro.
 */
type PostHogProps = NonNullable<Parameters<PostHog['capture']>[1]>;

/** API pública de analytics — falha silenciosa, nunca quebra o app. */
export function track(event: string, properties?: Record<string, unknown>): void {
  try {
    client?.capture(event, properties as PostHogProps | undefined);
  } catch {
    // Analytics é best-effort: SDK/serialização nunca bloqueiam o produto.
  }
}

export function identify(distinctId: string, properties?: Record<string, unknown>): void {
  try {
    client?.identify(distinctId, properties as PostHogProps | undefined);
  } catch {
    // Identificação segue a mesma garantia best-effort dos eventos.
  }
}

export function resetAnalytics(): void {
  try {
    client?.reset();
  } catch {
    // Logout continua mesmo se o SDK estiver indisponível.
  }
}

// getAnonSessionId() já memoiza após a 1ª leitura do SecureStore — resolver na hora do track()
// (em vez de guardar em state num componente pai) evita telas filhas sem acesso ao state do pai
// e um evento disparado antes do state assentar mandar anon_session_id: null (#114).
export function trackWithSession(event: string, properties?: Record<string, unknown>): void {
  void getAnonSessionId()
    .then((anonSessionId) => track(event, { ...properties, anon_session_id: anonSessionId }))
    .catch(() => undefined); // analytics falha em silêncio (CLAUDE.md regra 4)
}

/** Une a identidade Clerk ao funil aha-first sem expor credenciais ou bloquear o login. */
export function identifyWithSession(userId: string): void {
  void getAnonSessionId()
    .then((anonSessionId) => identify(userId, { user_id: userId, anon_session_id: anonSessionId }))
    .catch(() => undefined);
}
