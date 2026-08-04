import { isPetDetected, petSchema } from '@nino/shared';
import sharp from 'sharp';

import type { GenerationResult } from './generator.port';
import { dataUrlToBytes } from './storage.port';

export const GENERATION_QC_FAILURE_REASONS = [
  'qc_invalid_schema',
  'qc_empty_image',
  'qc_invalid_dimensions',
  'qc_missing_alpha',
] as const;
export type GenerationQcFailureReason = (typeof GENERATION_QC_FAILURE_REASONS)[number];

export type GenerationQcResult =
  | { ok: true }
  | { ok: false; reason: GenerationQcFailureReason };

/** QC barato e determinístico. Roda nos cutouts antes de qualquer upload/estado `done`. */
export async function inspectGenerationResult(
  result: GenerationResult,
  minimumDimension: number,
): Promise<GenerationQcResult> {
  const parsedSchema = petSchema.safeParse(result.schema);
  if (!parsedSchema.success || !isPetDetected(parsedSchema.data)) {
    return { ok: false, reason: 'qc_invalid_schema' };
  }

  const urls = result.portraits?.map(({ url }) => url) ?? [result.portraitUrl];
  for (const url of urls) {
    // O gerador stub é uma fronteira explícita sem imagem paga; seu protocolo próprio é
    // aceito para manter dev/e2e offline. O pipeline real sempre devolve data-url.
    if (url.startsWith('stub://portrait/')) continue;
    if (!url.startsWith('data:')) return { ok: false, reason: 'qc_empty_image' };

    let bytes: Buffer;
    try {
      bytes = dataUrlToBytes(url).bytes;
    } catch {
      return { ok: false, reason: 'qc_empty_image' };
    }
    if (bytes.length === 0) return { ok: false, reason: 'qc_empty_image' };

    try {
      const image = sharp(bytes, { failOn: 'warning' });
      const metadata = await image.metadata();
      if (!metadata.width || !metadata.height || metadata.width < minimumDimension || metadata.height < minimumDimension) {
        return { ok: false, reason: 'qc_invalid_dimensions' };
      }
      if (!metadata.hasAlpha) return { ok: false, reason: 'qc_missing_alpha' };

      const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      let hasForeground = false;
      let hasTransparency = false;
      for (let offset = info.channels - 1; offset < data.length; offset += info.channels) {
        const alpha = data[offset]!;
        if (alpha > 0) hasForeground = true;
        if (alpha < 255) hasTransparency = true;
        if (hasForeground && hasTransparency) break;
      }
      if (!hasForeground || !hasTransparency) return { ok: false, reason: 'qc_missing_alpha' };
    } catch {
      return { ok: false, reason: 'qc_empty_image' };
    }
  }

  return { ok: true };
}
