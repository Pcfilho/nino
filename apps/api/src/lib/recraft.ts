import { isDeliberateAbort, resolveGenerationHttpTimeoutMs, withNetworkTimeout } from './http-timeout';
import { serverEnv } from './server-env';

const REMOVE_BG_ENDPOINT = 'https://external.api.recraft.ai/v1/images/removeBackground';
const USER_ENDPOINT = 'https://external.api.recraft.ai/v1/users/me';
export const RECRAFT_REMOVE_BACKGROUND_MODEL = 'recraft-remove-background-v1';

export async function fetchRecraftCredits(
  timeoutMs = resolveGenerationHttpTimeoutMs(),
): Promise<number> {
  const { signal, cancel } = withNetworkTimeout(timeoutMs);
  try {
    const res = await fetch(USER_ENDPOINT, {
      headers: { Authorization: `Bearer ${serverEnv('RECRAFT_API_KEY')}` },
      signal,
    });
    if (!res.ok) throw new Error(`Recraft users/me falhou (${res.status})`);
    const data = (await res.json()) as { credits?: unknown };
    if (typeof data.credits !== 'number') {
      throw new Error('Recraft users/me não retornou credits numérico');
    }
    return data.credits;
  } finally {
    cancel();
  }
}

function sniffMime(buf: Uint8Array): string {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  return 'application/octet-stream';
}

export interface CutoutResult {
  bytes: Uint8Array;
  mimeType: 'image/webp';
}

export async function removeBackground(
  image: Uint8Array,
  tries = 4,
  onAttempt?: () => void,
  timeoutMs = resolveGenerationHttpTimeoutMs(),
): Promise<CutoutResult> {
  const ab = new ArrayBuffer(image.byteLength);
  new Uint8Array(ab).set(image);

  const authorization = `Bearer ${serverEnv('RECRAFT_API_KEY')}`;

  let lastFailure = 'sem resposta';
  let lastCause: unknown;
  for (let i = 1; i <= tries; i++) {
    onAttempt?.();
    const form = new FormData();
    form.append('file', new Blob([ab], { type: sniffMime(image) }), 'pet.png');
    form.append('response_format', 'b64_json');

    const { signal, cancel } = withNetworkTimeout(timeoutMs);
    let data: { image?: { b64_json?: string } };
    try {
      const res = await fetch(REMOVE_BG_ENDPOINT, {
        method: 'POST',
        headers: { Authorization: authorization },
        body: form,
        signal,
      });
      if (!res.ok) {
        lastFailure = String(res.status);
        lastCause = undefined;
        if (res.status < 500 || i === tries) break;
        await new Promise((r) => setTimeout(r, 1500 * i));
        continue;
      }
      data = (await res.json()) as { image?: { b64_json?: string } };
    } catch (e) {
      if (isDeliberateAbort(e)) throw e;
      lastCause = e;
      lastFailure = e instanceof Error ? e.message : String(e);
      if (i === tries) break;
      await new Promise((r) => setTimeout(r, 1500 * i));
      continue;
    } finally {
      cancel();
    }

    const b64 = data.image?.b64_json;
    if (!b64) throw new Error('Recraft removeBackground não retornou imagem');
    return { bytes: Uint8Array.from(Buffer.from(b64, 'base64')), mimeType: 'image/webp' };
  }
  throw new Error(`Recraft removeBackground falhou (${lastFailure})`, { cause: lastCause });
}
