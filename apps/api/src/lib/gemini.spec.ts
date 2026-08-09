const generateContent = jest.fn();
const GoogleGenAI = jest.fn(() => ({ models: { generateContent } }));

jest.mock('@google/genai', () => ({ GoogleGenAI }));

import { DEFAULT_GENERATION_VISION_MODEL } from '../config/env';
import {
  generatePortrait,
  geminiVisionJson,
  IMAGE_MODELS,
  resolveVisionModel,
  VISION_MODEL,
} from './gemini';

function imageResponse(data: string) {
  return { candidates: [{ content: { parts: [{ inlineData: { data } }] } }] };
}

function textResponse(texts: string[], usageMetadata?: Record<string, number>) {
  return {
    candidates: [{ content: { parts: texts.map((text) => ({ text })) } }],
    usageMetadata,
  };
}

describe('resolveVisionModel', () => {
  it('uses the live configured default when the environment is absent', () => {
    expect(resolveVisionModel(undefined)).toBe(DEFAULT_GENERATION_VISION_MODEL);
  });

  it('honors an operational environment override', () => {
    expect(resolveVisionModel('gemini-test-vision')).toBe('gemini-test-vision');
  });
});

describe('lib/gemini', () => {
  beforeEach(() => {
    process.env.GOOGLE_API_KEY = 'chave-de-teste';
    generateContent.mockReset();
  });

  describe('generatePortrait', () => {
    it('manda IMAGEM 1 = foto e IMAGEM 2 = style-ref, nessa ordem', async () => {
      generateContent.mockResolvedValue(imageResponse('cartoon'));

      await generatePortrait({
        photoBase64: 'foto',
        styleRefBase64: 'estilo',
        prompt: 'desenhe',
        photoMimeType: 'image/jpeg',
        styleRefMimeType: 'image/png',
      });

      expect(generateContent.mock.calls[0][0].contents).toEqual([
        { text: 'desenhe' },
        { inlineData: { mimeType: 'image/jpeg', data: 'foto' } },
        { inlineData: { mimeType: 'image/png', data: 'estilo' } },
      ]);
    });

    it('usa o Pro por default e o Flash só quando pedido', async () => {
      generateContent.mockResolvedValue(imageResponse('cartoon'));

      await generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' });
      await generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p', model: 'flash' });

      expect(generateContent.mock.calls.map(([request]) => request.model)).toEqual([
        'gemini-3-pro-image-preview',
        'gemini-2.5-flash-image',
      ]);
    });

    it('degrada para uma chamada sem aspectRatio quando o modelo rejeita o imageConfig', async () => {
      generateContent
        .mockRejectedValueOnce(new Error('INVALID_ARGUMENT: imageConfig not supported'))
        .mockResolvedValueOnce(imageResponse('cartoon'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).resolves.toBe('cartoon');

      expect(generateContent.mock.calls[0][0].config).toMatchObject({
        imageConfig: { aspectRatio: '1:1' },
      });
      expect(generateContent.mock.calls[1][0].config).not.toHaveProperty('imageConfig');
    });

    it('NÃO paga uma segunda chamada quando o erro não é sobre o imageConfig', async () => {
      generateContent.mockRejectedValue(new Error('RESOURCE_EXHAUSTED: quota'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).rejects.toThrow('RESOURCE_EXHAUSTED');
      expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('NÃO paga uma segunda chamada num INVALID_ARGUMENT genérico sem menção ao campo (#487)', async () => {
      generateContent.mockRejectedValue(new Error('INVALID_ARGUMENT: Unable to process input image'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).rejects.toThrow('INVALID_ARGUMENT');
      expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('degrada mesmo quando o campo rejeitado vem em snake_case (#487)', async () => {
      generateContent
        .mockRejectedValueOnce(new Error('Invalid JSON payload: Unknown name "image_config"'))
        .mockResolvedValueOnce(imageResponse('cartoon'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).resolves.toBe('cartoon');
      expect(generateContent).toHaveBeenCalledTimes(2);
    });

    it('conta uma tentativa por chamada de rede, inclusive a da degradação', async () => {
      const onAttempt = jest.fn();
      generateContent
        .mockRejectedValueOnce(new Error('aspectRatio inválido'))
        .mockResolvedValueOnce(imageResponse('cartoon'));

      await generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p', onAttempt });

      expect(onAttempt).toHaveBeenCalledTimes(2);
    });

    it('recusa uma resposta 200 sem parte de imagem', async () => {
      generateContent.mockResolvedValue(textResponse(['desculpe, não consigo']));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).rejects.toThrow('não retornou imagem');
    });
  });

  describe('geminiVisionJson', () => {
    it('pede JSON mode ao modelo de visão e devolve o objeto parseado', async () => {
      generateContent.mockResolvedValue(textResponse(['{"species":"dog"}']));

      await expect(geminiVisionJson('analise', 'foto')).resolves.toEqual({ species: 'dog' });

      const [request] = generateContent.mock.calls[0];
      expect(request.model).toBe(VISION_MODEL);
      expect(request.config).toEqual({ responseMimeType: 'application/json' });
      expect(request.contents).toEqual([
        { text: 'analise' },
        { inlineData: { mimeType: 'image/jpeg', data: 'foto' } },
      ]);
    });

    it('anuncia o mime real da foto, e não um jpeg fixo', async () => {
      generateContent.mockResolvedValue(textResponse(['{}']));

      await geminiVisionJson('analise', 'foto', 'image/png');

      expect(generateContent.mock.calls[0][0].contents[1]).toEqual({
        inlineData: { mimeType: 'image/png', data: 'foto' },
      });
    });

    it('sobrevive à cerca ```json que o modelo insiste em mandar mesmo em JSON mode', async () => {
      generateContent.mockResolvedValue(textResponse(['```json\n{"species":"cat"}\n```']));

      await expect(geminiVisionJson('analise', 'foto')).resolves.toEqual({ species: 'cat' });
    });

    it('junta múltiplas partes de texto antes de parsear', async () => {
      generateContent.mockResolvedValue(textResponse(['{"species":', '"dog"}']));

      await expect(geminiVisionJson('analise', 'foto')).resolves.toEqual({ species: 'dog' });
    });

    it('reporta o consumo de tokens — é o que alimenta o monitoramento de gasto', async () => {
      const onUsage = jest.fn();
      generateContent.mockResolvedValue(
        textResponse(['{}'], { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 20 }),
      );

      await geminiVisionJson('analise', 'foto', 'image/png', onUsage);

      expect(onUsage).toHaveBeenCalledWith({ inputTokens: 10, outputTokens: 3, totalTokens: 20 });
    });

    it('não inventa consumo quando o provider não manda usageMetadata', async () => {
      const onUsage = jest.fn();
      generateContent.mockResolvedValue(textResponse(['{}']));

      await geminiVisionJson('analise', 'foto', 'image/jpeg', onUsage);

      expect(onUsage).not.toHaveBeenCalled();
    });

    it('falha com um trecho da resposta quando o modelo não devolve JSON', async () => {
      generateContent.mockResolvedValue(textResponse(['isto não é json']));

      await expect(geminiVisionJson('analise', 'foto')).rejects.toThrow(
        'visão não retornou JSON válido: isto não é json',
      );
    });
  });
});
