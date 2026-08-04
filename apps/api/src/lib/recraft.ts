import { isDeliberateAbort, resolveGenerationHttpTimeoutMs, withNetworkTimeout } from './http-timeout';
import { serverEnv } from './server-env';

// Recraft entra SÓ no recorte (cutout). A geração (visão + style-ref + retrato) é 100% Gemini.
// Por quê Recraft aqui e não Nano Banana: Nano Banana NÃO tem alpha/transparência nem remove-bg;
// as alternativas in-Gemini custam ≥2 gerações e/ou arriscam alterar o pet. Recraft MASCARA a
// imagem que já existe (não regenera) → custo ~US$0,01–0,04, 1 call, zero drift de identidade.
const REMOVE_BG_ENDPOINT = 'https://external.api.recraft.ai/v1/images/removeBackground';
const USER_ENDPOINT = 'https://external.api.recraft.ai/v1/users/me';
export const RECRAFT_REMOVE_BACKGROUND_MODEL = 'recraft-remove-background-v1';

/**
 * Saldo de créditos da conta Recraft (#357).
 *
 * A Recraft é o SEGUNDO fornecedor pago do pipeline e o único fora do budget do Cloud Billing —
 * aquele alerta cobre só os projetos Google. Sem isto, saldo esgotado só aparece como
 * `generation_failed` em produção, indistinguível de um provider fora do ar, que foi exatamente
 * como o crédito do Gemini foi descoberto.
 *
 * A Recraft NÃO oferece alerta de saldo baixo (nem e-mail, nem webhook): a doc não documenta
 * nenhum, então o sinal tem que ser puxado por nós. Mesmo Bearer das gerações — a própria doc diz
 * que todos os tokens compartilham o mesmo saldo.
 */
export async function fetchRecraftCredits(
  timeoutMs = resolveGenerationHttpTimeoutMs(),
): Promise<number> {
  // #491: sem teto, um `fetch` pendurado aqui (chamado fora do pipeline, ver
  // `recraft-balance.service.ts`) travaria indefinidamente sem sequer estar segurando um job.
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
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg'; // Nano Banana Pro devolve JPEG
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png'; // Flash devolve PNG
  return 'application/octet-stream';
}

export interface CutoutResult {
  bytes: Uint8Array; // imagem recortada (WebP com alpha — formato que o Recraft devolve)
  mimeType: 'image/webp';
}

/** Recorta o fundo (matting ML). Recebe os bytes do retrato; devolve WebP transparente.
 * Recraft 5xx é intermitente (visto em testes) → retry com backoff antes de desistir.
 *
 * O MESMO backoff cobre a rejeição do `fetch` (ECONNRESET, timeout, DNS, TLS) — #488. O cutout é a
 * ÚLTIMA etapa do pipeline: quando ela roda, a geração já pagou o retrato no Nano Banana Pro (e os
 * sprites, no set completo). Desistir na primeira oscilação de rede jogava fora tudo isso e
 * entregava `generation_failed` ao tutor exatamente no clímax do funil.
 *
 * #491: cada tentativa carrega o SEU PRÓPRIO teto (`withNetworkTimeout`) — sem ele, os defaults do
 * undici (headersTimeout/bodyTimeout = 300s) multiplicados pelas 4 tentativas + backoff chegavam a
 * ~20min com um socket cego preso, o job em `processing` o tempo todo. */
export async function removeBackground(
  image: Uint8Array,
  tries = 4,
  onAttempt?: () => void,
  timeoutMs = resolveGenerationHttpTimeoutMs(),
): Promise<CutoutResult> {
  // Cópia para um ArrayBuffer "puro" (Blob não aceita Uint8Array<ArrayBufferLike> no TS estrito).
  const ab = new ArrayBuffer(image.byteLength);
  new Uint8Array(ab).set(image);

  // Lido UMA vez, FORA do laço: chave ausente é erro de CONFIGURAÇÃO, não falha transitória.
  // Dentro do try isto repetiria 4x, gastaria ~9s de worker num erro que nunca se resolve sozinho
  // e — pior — contaria 4 tentativas em `onAttempt` sem uma única chamada de rede, inflando o
  // `costUsd` do spend report (#357) e o freio de custo (#399) com gasto que nunca existiu.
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
        if (res.status < 500 || i === tries) break; // 4xx não adianta repetir
        await new Promise((r) => setTimeout(r, 1500 * i));
        continue;
      }
      // `res.json()` fica DENTRO do try junto com o `fetch`: o corpo é um WebP inteiro em base64
      // (centenas de KB), então é a janela de rede mais LONGA da chamada. Socket que morre no meio
      // do download é a mesma falha transitória do ECONNRESET, só que 200ms depois — deixá-lo fora
      // fecharia metade da porta que a #488 abriu.
      data = (await res.json()) as { image?: { b64_json?: string } };
    } catch (e) {
      // #491, critério 2: um abort DELIBERADO (o NOSSO teto de tempo dizendo "desista") não é
      // transitório — repeti-lo multiplicaria o teto por tentativa e devolveria exatamente o
      // comportamento que esta issue existe para eliminar. `BodyTimeoutError`/`HeadersTimeoutError`
      // do undici (defaults, sem relação com este AbortController) NÃO batem neste guard e
      // continuam caindo no `catch` abaixo, que é onde devem continuar sendo tratados como
      // transitórios.
      if (isDeliberateAbort(e)) throw e;
      lastCause = e;
      lastFailure = e instanceof Error ? e.message : String(e);
      if (i === tries) break;
      await new Promise((r) => setTimeout(r, 1500 * i));
      continue;
    } finally {
      cancel();
    }

    // Fora do try DE PROPÓSITO: um 200 com JSON bem-formado e sem imagem não é transitório —
    // repetir só queimaria chamada paga para chegar ao mesmo desfecho.
    const b64 = data.image?.b64_json;
    if (!b64) throw new Error('Recraft removeBackground não retornou imagem');
    return { bytes: Uint8Array.from(Buffer.from(b64, 'base64')), mimeType: 'image/webp' };
  }
  throw new Error(`Recraft removeBackground falhou (${lastFailure})`, { cause: lastCause });
}
