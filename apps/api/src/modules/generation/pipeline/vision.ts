import { geminiVisionJson, type GeminiUsage } from '../../../lib/gemini';
import { petSchema, type PetSchema } from './pet.schema';
import { EMBEDDED_PROMPTS, type ResolvedPrompt } from '../prompt-registry.defaults';

// Etapa 1 do pipeline: foto → schema do pet, via Gemini configurável (JSON mode). 100% Gemini.
//
// Calibração (aprendizado do tuning): schema RICO DEMAIS prejudica fidelidade — listar sombreado/
// streaking sutil faz o gerador clarear o pelo e inventar sobrancelhas. Então: cor dominante
// DECISIVA, só marcas grandes, sem detalhe sutil. Em inglês (modelos de imagem são EN-primário).
//
// GUARD: a visão decide `petDetected`/`confidence`/`rejectionReason` ANTES de gerar — não inventa
// pet quando a foto é humano/objeto/sem animal/blur. Ver `isPetDetected` no schema.
type MediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export const VISION_PROMPT_VERSION = EMBEDDED_PROMPTS.vision.version;

/** Extrai o `petSchema` (com guard) de uma foto (base64 sem prefixo data-url). Valida com Zod. */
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
