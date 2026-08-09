import { GoogleGenAI } from '@google/genai';

import { DEFAULT_GENERATION_VISION_MODEL } from '../config/env';
import { resolveGenerationHttpTimeoutMs } from './http-timeout';
import { serverEnv } from './server-env';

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
export function geminiClient(apiKey = serverEnv('GOOGLE_API_KEY')): GoogleGenAI {
  if (!client) {
    client = new GoogleGenAI({ apiKey, httpOptions: { timeout: resolveGenerationHttpTimeoutMs() } });
  }
  return client;
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

const IMAGE_CONFIG_FIELD_REJECTED = /image[_-]?config|aspect[_-]?ratio/i;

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
  photoBase64: string;
  styleRefBase64: string;
  prompt: string;
  model?: ImageModel;
  photoMimeType?: string;
  styleRefMimeType?: string;
  onAttempt?: () => void;
}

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
