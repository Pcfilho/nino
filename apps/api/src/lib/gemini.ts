import { GoogleGenAI } from '@google/genai';

import { DEFAULT_GENERATION_VISION_MODEL } from '../config/env';
import { resolveGenerationHttpTimeoutMs } from './http-timeout';
import { serverEnv } from './server-env';

// Pipeline 100% Gemini (visão + style-ref + retrato). Model por ETAPA:
// - Pro `gemini-3-pro-image-preview` (Nano Banana Pro): reveal (likeness crítico). ~US$0,13/img.
// - Flash `gemini-2.5-flash-image`: estados/sprites derivados (tarefa fácil). ~US$0,04/img.
// - Vision `gemini-3-flash-preview` (JSON mode): foto → schema.
export const IMAGE_MODELS = {
  pro: 'gemini-3-pro-image-preview',
  flash: 'gemini-2.5-flash-image',
} as const;
export type ImageModel = keyof typeof IMAGE_MODELS;
export function resolveVisionModel(value = process.env.GENERATION_VISION_MODEL): string {
  return value || DEFAULT_GENERATION_VISION_MODEL;
}
export const VISION_MODEL = resolveVisionModel();
export interface GeminiUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

let client: GoogleGenAI | null = null;
/** Shared Gemini client for every paid Gemini workload (image pipeline and Dr. Pet).
 *
 * #491: `httpOptions.timeout` põe um teto em CADA chamada de rede do SDK (vision E retrato passam
 * pelo mesmo client) — sem ele, um `fetch` pendurado no Gemini prendia o job pra sempre, do mesmo
 * jeito que a Recraft sem timeout. Por baixo o SDK monta o PRÓPRIO `AbortController` e aborta sem
 * motivo (`abortController.abort()`), então o erro chega com `.name === 'AbortError'` — o MESMO
 * nome que `withNetworkTimeout` (recraft.ts) produz manualmente, então nenhum consumidor do erro
 * precisa saber qual provider gerou o abort. Sem `retryOptions`: o SDK só ativa retry próprio
 * quando essa chave existe, e não queremos um retry escondido multiplicando o teto por tentativa. */
export function geminiClient(apiKey = serverEnv('GOOGLE_API_KEY')): GoogleGenAI {
  if (!client) {
    client = new GoogleGenAI({ apiKey, httpOptions: { timeout: resolveGenerationHttpTimeoutMs() } });
  }
  return client;
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

/**
 * Critério de retentabilidade da degradação de `imageConfig` (#487).
 *
 * `throwErrorIfNotOK` do `@google/genai` (node_modules/@google/genai/dist/node/index.mjs) monta o
 * `message` do `ApiError` com `JSON.stringify(errorBody)` — o corpo cru que o Google devolve, sem
 * separar "motivo estrutural" de "motivo de conteúdo". A ÚNICA coisa exposta como campo (`status`,
 * o código HTTP) é sempre 400 tanto para "não aceito este campo" quanto para "não processo esta
 * foto" — não dá para diferenciar por ali. Sobra o texto da mensagem.
 *
 * Por isso o termo solto `INVALID_ARGUMENT` era largo demais: essa família de erro HTTP cobre
 * qualquer 400, inclusive fotos que o modelo não processa — e cada retry nesse caso é uma segunda
 * chamada PAGA (~US$0,13 no Pro) fadada a falhar pelo mesmo motivo da primeira. O critério certo é
 * o erro CITAR o campo rejeitado. Cobre as duas grafias plausíveis do nome porque erros de "campo
 * desconhecido" do Google tanto ecoam a chave JSON que o SDK manda (camelCase, `imageConfig`)
 * quanto o nome do campo no proto (snake_case, `image_config`) — sem uma chamada real rejeitando o
 * campo não dá para saber qual, e a diferença entre as duas é o preço de uma imagem paga.
 */
const IMAGE_CONFIG_FIELD_REJECTED = /image[_-]?config|aspect[_-]?ratio/i;

// Geração de imagem (base64 sem prefixo). Flash às vezes rejeita imageConfig.aspectRatio → degrada.
async function generateImage(model: string, contents: Part[], onAttempt?: () => void): Promise<string> {
  for (const config of [
    { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
    { responseModalities: ['TEXT', 'IMAGE'] },
  ]) {
    try {
      onAttempt?.();
      const response = await geminiClient().models.generateContent({ model, contents, config });
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) if (part.inlineData?.data) return part.inlineData.data;
      throw new Error('Nano Banana não retornou imagem');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (config.imageConfig && IMAGE_CONFIG_FIELD_REJECTED.test(msg)) continue;
      throw e;
    }
  }
  throw new Error('Nano Banana não retornou imagem');
}

export interface PortraitInput {
  photoBase64: string; // foto do pet, base64 sem prefixo data-url (referência de identidade)
  styleRefBase64: string; // imagem-âncora "estilo Nino", base64 sem prefixo
  prompt: string;
  model?: ImageModel; // 'pro' (default, reveal) | 'flash' (estados)
  photoMimeType?: string;
  styleRefMimeType?: string;
  onAttempt?: () => void;
}

/** Gera o retrato cartoon (base64 sem prefixo) via Nano Banana. IMAGEM 1 = foto, IMAGEM 2 = style-ref. */
export async function generatePortrait({
  photoBase64,
  styleRefBase64,
  prompt,
  model = 'pro',
  photoMimeType = 'image/jpeg',
  styleRefMimeType = 'image/png',
  onAttempt,
}: PortraitInput): Promise<string> {
  return generateImage(IMAGE_MODELS[model], [
    { text: prompt },
    { inlineData: { mimeType: photoMimeType, data: photoBase64 } },
    { inlineData: { mimeType: styleRefMimeType, data: styleRefBase64 } },
  ], onAttempt);
}

/** Visão Gemini (JSON mode): foto → objeto JSON cru. Validação/zod fica em vision.ts. */
export async function geminiVisionJson(
  prompt: string,
  photoBase64: string,
  mimeType = 'image/jpeg',
  onUsage?: (usage: GeminiUsage) => void,
): Promise<unknown> {
  const response = await geminiClient().models.generateContent({
    model: VISION_MODEL,
    contents: [{ text: prompt }, { inlineData: { mimeType, data: photoBase64 } }],
    config: { responseMimeType: 'application/json' },
  });
  const usage = response.usageMetadata;
  if (usage) onUsage?.({
    inputTokens: usage.promptTokenCount ?? 0,
    outputTokens: usage.candidatesTokenCount ?? 0,
    totalTokens: usage.totalTokenCount ?? 0,
  });
  const text = (response.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text)
    .filter(Boolean)
    .join('')
    .trim();
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, ''));
  } catch {
    throw new Error(`visão não retornou JSON válido: ${text.slice(0, 120)}`);
  }
}
