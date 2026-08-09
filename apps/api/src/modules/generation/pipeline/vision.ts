import { geminiVisionJson, type GeminiUsage } from '../../../lib/gemini';
import { petSchema, type PetSchema } from './pet.schema';
import { EMBEDDED_PROMPTS, type ResolvedPrompt } from '../prompt-registry.defaults';

type MediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export const VISION_PROMPT_VERSION = EMBEDDED_PROMPTS.vision.version;

export async function extractPetSchema(
  photoBase64: string,
  mediaType: MediaType = 'image/jpeg',
  onUsage?: (usage: GeminiUsage) => void,
  prompt: Pick<ResolvedPrompt, 'content' | 'version'> = EMBEDDED_PROMPTS.vision,
): Promise<PetSchema> {
  const raw = await geminiVisionJson(prompt.content, photoBase64, mediaType, onUsage);
  const parsed = petSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`schema de visão inválido: ${parsed.error.issues[0]?.message}`);
  return parsed.data;
}
