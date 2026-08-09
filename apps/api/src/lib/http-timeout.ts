import { DEFAULT_GENERATION_HTTP_TIMEOUT_MS } from '../config/env';

export function resolveGenerationHttpTimeoutMs(
  value = process.env.GENERATION_HTTP_TIMEOUT_MS,
): number {
  const parsed = value ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_GENERATION_HTTP_TIMEOUT_MS;
}

export function withNetworkTimeout(timeoutMs: number): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof handle.unref === 'function') handle.unref();
  return { signal: controller.signal, cancel: () => clearTimeout(handle) };
}

export function isDeliberateAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}
