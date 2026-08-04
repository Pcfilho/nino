import type { GenerateInput, GenerationResult, GenerationStageTelemetry, Generator } from '../generator.port';
import {
  PET_EXPRESSIONS,
  type GenerationJobStage,
  type PetExpression,
  type SetPortrait,
} from '@nino/shared';
import { generatePortrait, IMAGE_MODELS, type GeminiUsage, type ImageModel, VISION_MODEL } from '../../../lib/gemini';
import { RECRAFT_REMOVE_BACKGROUND_MODEL, removeBackground } from '../../../lib/recraft';
import { trimTransparentFrame } from './cutout-frame';
import { extractPetSchema } from './vision';
import { isPetDetected, PetNotDetectedError, type PetSchema } from './pet.schema';
import { STYLE_REF_BASE64, STYLE_REF_MIME } from './styleref';
import { EMBEDDED_PROMPTS, type PromptKey, type ResolvedPrompt } from '../prompt-registry.defaults';
import type { StoragePort } from '../storage.port';

// Pipeline REAL v7 (foto → cartoon padronizado), 100% Gemini na geração + Recraft só no cutout:
//   foto → Gemini vision (schema + GUARD) → Nano Banana (busto padronizado) → Recraft (cutout)
// Resultado = data-url do cutout transparente. Ver tuning em .context/mascot-evolution/.
export const PORTRAIT_PROMPT_VERSION = EMBEDDED_PROMPTS.portrait.version;
export const GUARD_VERSION = 'pet-detected-v1';
export const PRICING_VERSION = '2026-07-19';

export interface PipelinePricing {
  vision: number;
  visionInputPerMillion: number;
  visionOutputPerMillion: number;
  imagePro: number;
  imageFlash: number;
  cutout: number;
}

const DEFAULT_PRICING: PipelinePricing = {
  vision: 0.002,
  visionInputPerMillion: 0.30,
  visionOutputPerMillion: 2.50,
  imagePro: 0.134,
  imageFlash: 0.039,
  cutout: 0.04,
};

interface PromptResolver {
  resolve(key: PromptKey): Promise<ResolvedPrompt>;
}

const embeddedPromptResolver: PromptResolver = {
  async resolve(key) {
    return { key, ...EMBEDDED_PROMPTS[key], source: 'embedded' };
  },
};

export class PipelineGenerator implements Generator {
  constructor(
    private readonly model: ImageModel = 'pro',
    private readonly pricing: PipelinePricing = DEFAULT_PRICING,
    private readonly prompts: PromptResolver = embeddedPromptResolver,
    private readonly storage?: StoragePort,
  ) {} // 'pro' = reveal (likeness crítico)

  async generate(
    input: GenerateInput,
    onStage?: (metric: GenerationStageTelemetry) => Promise<void>,
    onProgress?: (stage: GenerationJobStage) => Promise<void>,
  ): Promise<GenerationResult> {
    await safeNotify(onProgress, 'reading');
    const { base64: photoBase64, mimeType } = await resolvePhoto(input.photo, this.storage);
    const visionPrompt = await this.prompts.resolve('vision');

    // 1) visão + GUARD — não inventa pet; trava se não houver pet identificável.
    let visionUsage: GeminiUsage | undefined;
    const schema = await measureStage(
      {
        stage: 'vision',
        modelId: VISION_MODEL,
        promptVersion: visionPrompt.version,
        costUsd: () => visionUsage
          ? (visionUsage.inputTokens * this.pricing.visionInputPerMillion + visionUsage.outputTokens * this.pricing.visionOutputPerMillion) / 1_000_000
          : this.pricing.vision,
        costKind: () => visionUsage ? 'actual' : 'estimated',
        pricingVersion: PRICING_VERSION,
        attemptCount: 1,
        providerUsage: () => visionUsage ? { ...visionUsage } : undefined,
      },
      () => extractPetSchema(photoBase64, mimeType, (usage) => { visionUsage = usage; }, visionPrompt),
      onStage,
    );
    if (!isPetDetected(schema)) {
      // O erro classifica a razão uma única vez; telemetria e wire passam a contar a MESMA
      // história, em vez de duas classificações que podem divergir com o tempo.
      const failure = new PetNotDetectedError(schema.rejectionReason ?? 'pet não identificado na imagem');
      await safeNotify(onStage, { stage: 'guard', modelId: 'internal', promptVersion: GUARD_VERSION, costUsd: 0, costKind: 'actual', pricingVersion: PRICING_VERSION, attemptCount: 1, latencyMs: 0, status: 'failed', failureReason: failure.code });
      throw failure;
    }
    await safeNotify(onStage, { stage: 'guard', modelId: 'internal', promptVersion: GUARD_VERSION, costUsd: 0, costKind: 'actual', pricingVersion: PRICING_VERSION, attemptCount: 1, latencyMs: 0, status: 'succeeded' });
    const portraitPrompt = await this.prompts.resolve('portrait');

    // 2) Cada expressão reutiliza o MESMO PetSchema e style-anchor. Herói usa Pro; as quatro
    // derivações usam Flash. Cada call mantém sua própria métrica/custo append-only.
    const expressions: readonly PetExpression[] = input.mode === 'set' ? (input.expressions ?? PET_EXPRESSIONS) : ['heroi'];
    let heroBustUrl: string | undefined;
    const generatedBusts: Array<{ expression: PetExpression; bytes: Uint8Array }> = [];
    await safeNotify(onProgress, 'generating');
    for (const expression of expressions) {
      const imageModel = expression === 'heroi' ? this.model : 'flash';
      let imageAttempts = 0;
      const bust64 = await measureStage({
        stage: 'image',
        modelId: IMAGE_MODELS[imageModel],
        promptVersion: `${portraitPrompt.version}-${expression}`,
        costUsd: () => (imageModel === 'pro' ? this.pricing.imagePro : this.pricing.imageFlash) * imageAttempts,
        costKind: 'estimated',
        pricingVersion: PRICING_VERSION,
        attemptCount: () => imageAttempts,
      }, () => generatePortrait({
        photoBase64,
        styleRefBase64: STYLE_REF_BASE64,
        prompt: buildPortraitPrompt(schema, expression, portraitPrompt.content),
        model: imageModel,
        photoMimeType: mimeType,
        styleRefMimeType: STYLE_REF_MIME,
        onAttempt: () => imageAttempts++,
      }), onStage);
      const bustBytes = Uint8Array.from(Buffer.from(bust64, 'base64'));
      if (expression === 'heroi') {
        heroBustUrl = `data:${sniffImageMime(bustBytes)};base64,${bust64}`;
      }
      generatedBusts.push({ expression, bytes: bustBytes });
    }

    // 3) Um cutout transparente e instrumentado por expressão.
    const portraits: SetPortrait[] = [];
    await safeNotify(onProgress, 'cutting');
    for (const { expression, bytes } of generatedBusts) {
      let cutoutAttempts = 0;
      const cutout = await measureStage(
        {
          stage: 'cutout',
          modelId: RECRAFT_REMOVE_BACKGROUND_MODEL,
          promptVersion: `none-${expression}`,
          costUsd: () => this.pricing.cutout * cutoutAttempts,
          costKind: 'estimated',
          pricingVersion: PRICING_VERSION,
          attemptCount: () => cutoutAttempts,
        },
        () => removeBackground(bytes, 4, () => cutoutAttempts++),
        onStage,
      );
      // Fora do `measureStage`: o recorte é nosso, e contá-lo faria o `latencyMs` do cutout medir
      // duas coisas.
      const enquadrado = await trimTransparentFrame(cutout.bytes);
      portraits.push({
        expression,
        url: `data:${cutout.mimeType};base64,${Buffer.from(enquadrado).toString('base64')}`,
      });
    }

    return {
      portraitUrl: portraits[0].url,
      portraits: input.mode === 'set' ? portraits : undefined,
      bustUrl: heroBustUrl,
      schema,
    };
  }
}

async function measureStage<T>(
  base: Omit<GenerationStageTelemetry, 'costUsd' | 'costKind' | 'attemptCount' | 'providerUsage' | 'latencyMs' | 'status' | 'failureReason'> & {
    costUsd: number | (() => number);
    costKind: GenerationStageTelemetry['costKind'] | (() => GenerationStageTelemetry['costKind']);
    attemptCount: number | (() => number);
    providerUsage?: GenerationStageTelemetry['providerUsage'] | (() => GenerationStageTelemetry['providerUsage']);
  },
  operation: () => Promise<T>,
  report?: (metric: GenerationStageTelemetry) => Promise<void>,
): Promise<T> {
  const started = performance.now();
  const metricBase = () => ({
    ...base,
    costUsd: typeof base.costUsd === 'function' ? base.costUsd() : base.costUsd,
    costKind: typeof base.costKind === 'function' ? base.costKind() : base.costKind,
    attemptCount: typeof base.attemptCount === 'function' ? base.attemptCount() : base.attemptCount,
    providerUsage: typeof base.providerUsage === 'function' ? base.providerUsage() : base.providerUsage,
  });
  try {
    const result = await operation();
    await safeNotify(report, { ...metricBase(), latencyMs: Math.round(performance.now() - started), status: 'succeeded' });
    return result;
  } catch (error) {
    const failureReason = sanitizeStageFailure(base.stage, error);
    await safeNotify(report, { ...metricBase(), latencyMs: Math.round(performance.now() - started), status: 'failed', failureReason });
    throw error;
  }
}

async function safeNotify<T>(
  report: ((value: T) => Promise<void>) | undefined,
  value: T,
): Promise<void> {
  try { await report?.(value); } catch { /* observabilidade nunca altera o resultado pago */ }
}

function sanitizeStageFailure(stage: string, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return /timeout|timed out|abort/i.test(message) ? `${stage}_timeout` : `${stage}_provider_error`;
}

// Identidade vinda da foto, mas NÃO faz parte do mascote padronizado (acessórios/contexto/cor-sutil).
const ACCESSORY =
  /collar|tag|leash|harness|clothes|clothing|bandana|bow|hat|background|floor|tile|sofa|couch|grass|carpet|light|shadow|grizzl|streak|sock|paw|leg|foot|feet|toe/i;

// Backbone da consistência v7 (EN, padronizado, fiel, cozy). Aprendizados do tuning:
// modelo PADRONIZADO (não cópia da foto) · cor decisiva sem clarear · sem sobrancelha inventada ·
// busto head+chest com margem (cutout resolve o fundo) · sem acessórios.
export function buildPortraitPrompt(
  s: PetSchema,
  expression: PetExpression = 'heroi',
  template: string = EMBEDDED_PROMPTS.portrait.content,
): string {
  const marks =
    s.markings
      .filter((m) => !ACCESSORY.test(`${m.desc} ${m.location}`))
      .map((m) => `${m.desc} @ ${m.location}`)
      .join('; ') || 'no distinctive markings';
  const feats = s.distinguishingFeatures.filter((f) => !ACCESSORY.test(f));
  const extra = [
    s.coatLength && `${s.coatLength} coat`,
    s.faceShape && `${s.faceShape} face`,
    feats.length && `notable: ${feats.join(', ')}`,
  ]
    .filter(Boolean)
    .join(', ');
  const species = s.species === 'cat' ? 'cat' : 'dog';
  const expressionInstruction: Record<PetExpression, string> = {
    heroi: 'Expression: confident gentle hero, calm closed mouth.',
    feliz: 'Expression: visibly happy, warm smile, bright friendly eyes.',
    soninho: 'Expression: sleepy and cozy, relaxed eyelids, peaceful face.',
    celebracao: 'Expression: joyful celebration, delighted eyes and cheerful smile.',
    atento: 'Expression: alert and curious, focused eyes, ears naturally attentive.',
  };
  return template
    .replaceAll('{{identity}}', `Identity — ${species}, ${s.breedGuess}, ${s.baseColor} coat, ${s.pattern} pattern, markings (${marks}), ${s.eyeColor} eyes, ${s.earType} ears${extra ? `, ${extra}` : ''}.`)
    .replaceAll('{{faithfulness}}', `Faithfulness (CRITICAL) — keep the coat its true, deep ${s.baseColor}; do NOT lighten, wash out, or add grizzling/highlights.`)
    .replaceAll('{{expression}}', expressionInstruction[expression]);
}

function parseDataUrl(photo: string): { base64: string; mimeType: 'image/jpeg' | 'image/png' } {
  const m = /^data:(image\/(?:jpeg|jpg|png));base64,(.*)$/i.exec(photo);
  if (m) {
    const mime = m[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
    return { base64: m[2], mimeType: mime };
  }
  return { base64: photo, mimeType: 'image/jpeg' };
}

function sniffImageMime(buf: Uint8Array): 'image/jpeg' | 'image/png' {
  return buf[0] === 0x89 && buf[1] === 0x50 ? 'image/png' : 'image/jpeg';
}

// A foto de entrada pode chegar como data-url (fluxo direto) OU como URL do bucket
// (após o storage.put no enqueue). Se for URL, busca os bytes e converte p/ base64.
async function resolvePhoto(
  photo: string,
  storage?: StoragePort,
): Promise<{ base64: string; mimeType: 'image/jpeg' | 'image/png' }> {
  if (storage?.owns(photo)) {
    const object = await storage.read(photo);
    return {
      base64: object.bytes.toString('base64'),
      mimeType: sniffImageMime(object.bytes),
    };
  }
  if (photo.startsWith('http://') || photo.startsWith('https://')) {
    const res = await fetch(photo);
    if (!res.ok) throw new Error(`falha ao buscar foto de entrada (${photo}): HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    return { base64: buf.toString('base64'), mimeType: sniffImageMime(buf) };
  }
  return parseDataUrl(photo);
}
