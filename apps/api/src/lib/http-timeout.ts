import { DEFAULT_GENERATION_HTTP_TIMEOUT_MS } from '../config/env';

// Teto por tentativa de rede do pipeline pago (#491). Lido do env com fallback — nunca um literal
// solto dentro de `recraft.ts`/`gemini.ts`, que são dois consumidores independentes e divergiriam
// em silêncio se cada um guardasse o próprio default.
export function resolveGenerationHttpTimeoutMs(
  value = process.env.GENERATION_HTTP_TIMEOUT_MS,
): number {
  const parsed = value ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_GENERATION_HTTP_TIMEOUT_MS;
}

/**
 * Teto de UMA chamada de rede via `AbortController` manual — de propósito, e não
 * `AbortSignal.timeout()`. Os dois abortam a `fetch`, mas com nomes DIFERENTES: `abortController.
 * abort()` sem motivo produz `DOMException` com `.name === 'AbortError'`; `AbortSignal.timeout()`
 * produz `.name === 'TimeoutError'` (medido, Node 24). O guard que distingue "desistimos de
 * propósito" (não repetir) de "falha transitória de rede" (repetir) só existe se o abort tiver UM
 * nome estável — por isso o controller manual, não a API mais nova.
 *
 * `unref()` no timer: um teto que nunca dispara (porque a chamada terminou antes) não pode ser o
 * motivo do processo continuar vivo — mesma cautela que o SDK do Gemini toma no dele.
 */
export function withNetworkTimeout(timeoutMs: number): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController();
  const handle = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof handle.unref === 'function') handle.unref();
  return { signal: controller.signal, cancel: () => clearTimeout(handle) };
}

/**
 * `true` só para o abort DELIBERADO do nosso próprio teto (ver `withNetworkTimeout`) — nunca para
 * `BodyTimeoutError`/`HeadersTimeoutError` do undici (defaults, sem relação com este teto) nem
 * para qualquer outra falha de rede, que continuam sendo transitórias e devem seguir repetindo.
 *
 * Checagem por DUCK TYPING (`.name`), não `instanceof Error`: o `DOMException` que o Node gera
 * internamente pro `AbortController.abort()` pode vir de um realm diferente do `Error` global de
 * quem chama isto — medido no próprio harness de teste (Jest cria um realm por arquivo) — e
 * `instanceof` falha silenciosamente atravessando realms mesmo quando o objeto É um erro de abort
 * de verdade. Testar o nome é o que sobrevive a essa fronteira.
 */
export function isDeliberateAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}
