// Boundary externo (ADR 0006): a geração fica atrás de um port. 1A usa StubGenerator
// (sem chave/custo); 1B troca pelo PipelineGenerator real (genai vision+guard→NanoBanana→Recraft).
import {
  PET_EXPRESSIONS,
  type GenerationJobStage,
  type GenerationMode,
  type PetExpression,
  type SetPortrait,
} from '@nino/shared';

export interface GenerateInput {
  photo: string;
  style: string;
  mode: GenerationMode;
  expressions?: readonly PetExpression[];
}

export interface GenerationResult {
  portraitUrl: string;
  bustUrl?: string;
  schema?: unknown;
  portraits?: SetPortrait[];
}

export type GenerationStageName = 'vision' | 'guard' | 'image' | 'cutout';
export interface GenerationStageTelemetry {
  stage: GenerationStageName;
  modelId: string;
  promptVersion: string;
  costUsd: number;
  costKind: 'actual' | 'estimated';
  pricingVersion: string;
  attemptCount: number;
  providerUsage?: Record<string, number>;
  latencyMs: number;
  status: 'succeeded' | 'failed';
  failureReason?: string;
}

export interface Generator {
  generate(
    input: GenerateInput,
    onStage?: (metric: GenerationStageTelemetry) => Promise<void>,
    onProgress?: (stage: GenerationJobStage) => Promise<void>,
  ): Promise<GenerationResult>;
}

export const GENERATOR = Symbol('GENERATOR');

// Valida o fluxo ASSÍNCRONO sem IA. Determinístico.
export class StubGenerator implements Generator {
  async generate(input: GenerateInput): Promise<GenerationResult> {
    const portrait = (expression: PetExpression): SetPortrait => ({
      expression,
      url: `stub://portrait/${input.style}/${expression}.png`,
    });
    const portraits = input.mode === 'set' ? (input.expressions ?? PET_EXPRESSIONS).map(portrait) : undefined;
    return {
      portraitUrl: portraits?.[0]?.url ?? portrait('heroi').url,
      portraits,
      schema: { petDetected: true, confidence: 1, species: 'dog' },
    };
  }
}
