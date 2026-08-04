import sharp from 'sharp';

import type { GenerationResult } from './generator.port';
import { inspectGenerationResult } from './generation-qc';

const detectedSchema = {
  petDetected: true,
  confidence: 0.9,
  species: 'dog',
};

async function cutoutDataUrl(options: { width?: number; height?: number; transparent?: boolean } = {}) {
  const width = options.width ?? 256;
  const height = options.height ?? 256;
  const alpha = options.transparent === false ? 255 : 0;
  const bytes = await sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha } },
  })
    .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><rect x="64" y="64" width="128" height="128" fill="red"/></svg>`) }])
    .webp()
    .toBuffer();
  return `data:image/webp;base64,${bytes.toString('base64')}`;
}

function result(portraitUrl: string, schema: unknown = detectedSchema): GenerationResult {
  return { portraitUrl, schema };
}

describe('inspectGenerationResult', () => {
  it('aceita schema detectado, dimensões mínimas e alpha útil', async () => {
    await expect(inspectGenerationResult(result(await cutoutDataUrl()), 256)).resolves.toEqual({ ok: true });
  });

  it('rejeita schema de visão ausente ou sem pet detectado', async () => {
    const url = await cutoutDataUrl();
    await expect(inspectGenerationResult({ portraitUrl: url }, 256)).resolves.toEqual({ ok: false, reason: 'qc_invalid_schema' });
    await expect(inspectGenerationResult(result(url, { ...detectedSchema, petDetected: false }), 256)).resolves.toEqual({ ok: false, reason: 'qc_invalid_schema' });
  });

  it('rejeita imagem vazia, pequena ou sem transparência', async () => {
    await expect(inspectGenerationResult(result('data:image/webp;base64,'), 256)).resolves.toEqual({ ok: false, reason: 'qc_empty_image' });
    await expect(inspectGenerationResult(result(await cutoutDataUrl({ width: 128, height: 128 })), 256)).resolves.toEqual({ ok: false, reason: 'qc_invalid_dimensions' });
    await expect(inspectGenerationResult(result(await cutoutDataUrl({ transparent: false })), 256)).resolves.toEqual({ ok: false, reason: 'qc_missing_alpha' });
  });

  it('valida todas as imagens de um set', async () => {
    const valid = await cutoutDataUrl();
    const invalid = await cutoutDataUrl({ transparent: false });
    const set: GenerationResult = {
      portraitUrl: valid,
      schema: detectedSchema,
      portraits: [
        { expression: 'heroi', url: valid },
        { expression: 'feliz', url: invalid },
      ],
    };
    await expect(inspectGenerationResult(set, 256)).resolves.toEqual({ ok: false, reason: 'qc_missing_alpha' });
  });
});
