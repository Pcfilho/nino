import PostHog from 'posthog-react-native';

import { getAnonSessionId } from './anonSession';

let client: PostHog | null = null;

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

type PostHogProps = NonNullable<Parameters<PostHog['capture']>[1]>;

export function track(event: string, properties?: Record<string, unknown>): void {
  try {
    client?.capture(event, properties as PostHogProps | undefined);
  } catch {
  }
}

export function identify(distinctId: string, properties?: Record<string, unknown>): void {
  try {
    client?.identify(distinctId, properties as PostHogProps | undefined);
  } catch {
  }
}

export function resetAnalytics(): void {
  try {
    client?.reset();
  } catch {
  }
}

export function trackWithSession(event: string, properties?: Record<string, unknown>): void {
  void getAnonSessionId()
    .then((anonSessionId) => track(event, { ...properties, anon_session_id: anonSessionId }))
    .catch(() => undefined);
}

export function identifyWithSession(userId: string): void {
  void getAnonSessionId()
    .then((anonSessionId) => identify(userId, { user_id: userId, anon_session_id: anonSessionId }))
    .catch(() => undefined);
}
