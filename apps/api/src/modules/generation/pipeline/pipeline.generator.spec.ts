import sharp from 'sharp';

import { PipelineGenerator } from './pipeline.generator';
import { extractPetSchema } from './vision';
import { PET_EXPRESSIONS } from '@nino/shared';
import { generatePortrait } from '../../../lib/gemini';
import { removeBackground } from '../../../lib/recraft';
import type { PromptRegistryService } from '../prompt-registry.service';
import type { StoragePort } from '../storage.port';

jest.mock('../../../lib/gemini', () => ({
  IMAGE_MODELS: { pro: 'gemini-3-pro-image-preview', flash: 'gemini-2.5-flash-image' },
  VISION_MODEL: 'gemini-3-flash-preview',
  generatePortrait: jest.fn().mockImplementation(async (input: { onAttempt?: () => void }) => {
    input.onAttempt?.();
    return Buffer.from('jpeg').toString('base64');
  }),
}));
jest.mock('../../../lib/recraft', () => ({
  RECRAFT_REMOVE_BACKGROUND_MODEL: 'recraft-remove-background-v1',
  removeBackground: jest.fn().mockImplementation(async (_image: Uint8Array, _tries: number, onAttempt?: () => void) => {
    onAttempt?.();
    return { bytes: Uint8Array.from([0x89, 0x50]), mimeType: 'image/webp' };
  }),
}));
jest.mock('./vision', () => ({
  VISION_PROMPT_VERSION: 'vision-pet-identity-v7',
  extractPetSchema: jest.fn(),
}));

const detected = {
  petDetected: true,
  confidence: 0.9,
  rejectionReason: null,
  multiplePets: false,
  species: 'dog' as const,
  breedGuess: 'SRD',
  baseColor: 'black',
  pattern: 'solid',
  markings: [],
  eyeColor: 'brown',
  earType: 'floppy',
  coatLength: 'short',
  faceShape: 'round',
  distinguishingFeatures: [],
  traits: [],
};

describe('PipelineGenerator telemetry', () => {
  it('lê referências privadas pelo storage autenticado, sem fetch público', async () => {
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    const storage: StoragePort = {
      put: jest.fn(),
      delete: jest.fn(),
      read: jest.fn().mockResolvedValue({ bytes: Buffer.from('photo'), contentType: 'image/jpeg' }),
      deliveryUrl: jest.fn(),
      canonicalRef: jest.fn(),
      owns: jest.fn().mockReturnValue(true),
    };
    const fetchSpy = jest.spyOn(global, 'fetch');

    await new PipelineGenerator('pro', undefined, undefined, storage).generate({
      photo: 'gs://nino-assets/jobs/job/input',
      style: 'pixar',
      mode: 'single',
    });

    expect(storage.read).toHaveBeenCalledWith('gs://nino-assets/jobs/job/input');
    expect(extractPetSchema).toHaveBeenCalledWith(
      Buffer.from('photo').toString('base64'),
      'image/jpeg',
      expect.any(Function),
      expect.any(Object),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('detecta PNG pelos bytes mesmo quando o storage declara JPEG', async () => {
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const storage: StoragePort = {
      put: jest.fn(), delete: jest.fn(),
      read: jest.fn().mockResolvedValue({ bytes: png, contentType: 'image/jpeg' }),
      deliveryUrl: jest.fn(), canonicalRef: jest.fn(), owns: jest.fn().mockReturnValue(true),
    };

    await new PipelineGenerator('pro', undefined, undefined, storage).generate({
      photo: 'gs://nino-assets/jobs/job/input', style: 'pixar', mode: 'single',
    });

    expect(extractPetSchema).toHaveBeenCalledWith(
      png.toString('base64'), 'image/png', expect.any(Function), expect.any(Object),
    );
  });

  it('avança o estágio antes de ler, gerar e recortar', async () => {
    const events: string[] = [];
    (extractPetSchema as jest.Mock).mockImplementationOnce(async () => {
      events.push('vision-operation');
      return detected;
    });
    (generatePortrait as jest.Mock).mockImplementationOnce(async () => {
      events.push('image-operation');
      return Buffer.from('jpeg').toString('base64');
    });
    (removeBackground as jest.Mock).mockImplementationOnce(async () => {
      events.push('cutout-operation');
      return { bytes: Uint8Array.from([0x89, 0x50]), mimeType: 'image/webp' };
    });
    const progress = jest.fn(async (stage: string) => {
      events.push(stage);
    });

    await new PipelineGenerator().generate(
      { photo: 'AAAA', style: 'pixar', mode: 'single' },
      undefined,
      progress,
    );

    expect(events).toEqual([
      'reading',
      'vision-operation',
      'generating',
      'image-operation',
      'cutting',
      'cutout-operation',
    ]);
  });

  it('reporta custo, latência, modelo e versão dos quatro estágios', async () => {
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    const report = jest.fn().mockResolvedValue(undefined);
    const generator = new PipelineGenerator('pro', {
      vision: 0.002,
      visionInputPerMillion: 0.30,
      visionOutputPerMillion: 2.50,
      imagePro: 0.134,
      imageFlash: 0.039,
      cutout: 0.04,
    });

    await generator.generate({ photo: 'AAAA', style: 'pixar', mode: 'single' }, report);

    expect(report).toHaveBeenCalledTimes(4);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'vision', modelId: 'gemini-3-flash-preview', costUsd: 0.002, status: 'succeeded' }));
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'image', promptVersion: 'portrait-nino-v7-heroi', costUsd: 0.134 }));
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'cutout', costUsd: 0.04 }));
  });

  it('consome prompts ativos e reporta as versões resolvidas', async () => {
    jest.clearAllMocks();
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    const report = jest.fn().mockResolvedValue(undefined);
    const registry = {
      resolve: jest.fn(async (key: 'vision' | 'portrait') => key === 'vision'
        ? { key, version: 'vision-db-v8', content: 'VISION DB', source: 'database' as const }
        : { key, version: 'portrait-db-v8', content: 'PORTRAIT DB {{identity}} {{faithfulness}} {{expression}}', source: 'database' as const }),
    } as unknown as PromptRegistryService;

    await new PipelineGenerator('pro', undefined, registry).generate(
      { photo: 'AAAA', style: 'pixar', mode: 'single' },
      report,
    );

    expect(registry.resolve).toHaveBeenCalledWith('vision');
    expect(registry.resolve).toHaveBeenCalledWith('portrait');
    expect(extractPetSchema).toHaveBeenCalledWith('AAAA', 'image/jpeg', expect.any(Function), expect.objectContaining({
      version: 'vision-db-v8',
      content: 'VISION DB',
    }));
    expect(generatePortrait).toHaveBeenCalledWith(expect.objectContaining({
      prompt: expect.stringContaining('PORTRAIT DB Identity — dog, SRD'),
    }));
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'vision', promptVersion: 'vision-db-v8' }));
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'image', promptVersion: 'portrait-db-v8-heroi' }));
  });

  it('persiste guard reject com motivo antes de falhar', async () => {
    (extractPetSchema as jest.Mock).mockResolvedValueOnce({ ...detected, petDetected: false, confidence: 0, rejectionReason: 'no animal' });
    const report = jest.fn().mockResolvedValue(undefined);

    await expect(new PipelineGenerator().generate({ photo: 'AAAA', style: 'pixar', mode: 'single' }, report)).rejects.toThrow('no animal');
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ stage: 'guard', status: 'failed', failureReason: 'guard_no_pet' }));
  });

  it('analisa a foto uma vez e gera as 5 expressões com herói Pro e derivadas Flash', async () => {
    jest.clearAllMocks();
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    const report = jest.fn().mockResolvedValue(undefined);
    const progress = jest.fn().mockResolvedValue(undefined);

    const result = await new PipelineGenerator().generate({
      photo: 'AAAA',
      style: 'pixar',
      mode: 'set',
    }, report, progress);

    expect(extractPetSchema).toHaveBeenCalledTimes(1);
    expect(generatePortrait).toHaveBeenCalledTimes(5);
    expect(removeBackground).toHaveBeenCalledTimes(5);
    expect(report).toHaveBeenCalledTimes(12);
    expect(progress.mock.calls.flat()).toEqual(['reading', 'generating', 'cutting']);
    expect(Math.max(...(generatePortrait as jest.Mock).mock.invocationCallOrder)).toBeLessThan(
      Math.min(...(removeBackground as jest.Mock).mock.invocationCallOrder),
    );
    expect(result.portraits?.map(({ expression }) => expression)).toEqual(PET_EXPRESSIONS);
    expect(result.portraitUrl).toBe(result.portraits?.[0]?.url);
    expect((generatePortrait as jest.Mock).mock.calls.map(([input]) => input.model)).toEqual([
      'pro', 'flash', 'flash', 'flash', 'flash',
    ]);
  });
});

/** Cerca de FIAÇÃO: `cutout-frame.spec.ts` prova que o recorte recorta, esta prova que o pipeline o chama. */
describe('PipelineGenerator recorta a moldura do cutout', () => {
  it('o data-url que sai do pipeline não tem margem transparente embaixo', async () => {
    const LADO = 240;
    const MARGEM = 30;
    const conteudo = LADO - MARGEM * 2;
    const comMargem = await sharp({
      create: { width: LADO, height: LADO, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 / 255 } },
    })
      .composite([{
        input: Buffer.from(`<svg width="${conteudo}" height="${conteudo}"><circle cx="${conteudo / 2}" cy="${conteudo / 2}" r="${conteudo / 2}" fill="rgb(200,120,60)"/></svg>`),
        top: MARGEM,
        left: MARGEM,
      }])
      .webp()
      .toBuffer();
    (extractPetSchema as jest.Mock).mockResolvedValueOnce(detected);
    (removeBackground as jest.Mock).mockImplementationOnce(
      async (_image: Uint8Array, _tries: number, onAttempt?: () => void) => {
        onAttempt?.();
        return { bytes: new Uint8Array(comMargem), mimeType: 'image/webp' };
      },
    );

    const resultado = await new PipelineGenerator().generate({
      photo: 'data:image/jpeg;base64,' + Buffer.from('foto').toString('base64'),
      style: 'pixar',
      mode: 'single',
    });

    const bytes = Buffer.from(resultado.portraitUrl.split(',')[1]!, 'base64');
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(conteudo);
    expect(meta.height).toBe(conteudo);
  });
});
