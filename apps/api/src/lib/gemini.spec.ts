const generateContent = jest.fn();
const GoogleGenAI = jest.fn(() => ({ models: { generateContent } }));

// Mocka a FRONTEIRA paga (o SDK), não o módulo sob teste: a lógica de degradação, de ordem das
// partes e de parse do JSON continua sendo a de verdade. `lib/gemini.ts` tinha 16% de cobertura de
// funções porque todo consumidor mockava o módulo inteiro (#482).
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
      // A ordem não é estética: o prompt do reveal fala de "IMAGEM 1" e "IMAGEM 2". Trocar as duas
      // não quebra tipo nenhum, não gera erro, e destrói o likeness do pet — que é o hook do
      // produto inteiro.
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
      // Diferença de ~US$0,13 para ~US$0,04 por imagem, e de qualidade de likeness. Um default
      // trocado por engano é caro nos dois sentidos.
      generateContent.mockResolvedValue(imageResponse('cartoon'));

      await generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' });
      await generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p', model: 'flash' });

      // Literais de propósito, e não `IMAGE_MODELS.pro`/`.flash`: comparar a saída com a mesma
      // constante que a produz prova o mapeamento e não o VALOR. Com as constantes, trocar `pro` e
      // `flash` no `IMAGE_MODELS` passava verde — e o reveal, a única imagem que o tutor vê,
      // passaria a sair no Flash enquanto os sprites derivados iriam no Pro (~2x o custo do set).
      expect(generateContent.mock.calls.map(([request]) => request.model)).toEqual([
        'gemini-3-pro-image-preview',
        'gemini-2.5-flash-image',
      ]);
    });

    it('degrada para uma chamada sem aspectRatio quando o modelo rejeita o imageConfig', async () => {
      // A segunda chamada é PAGA. Ela só se justifica quando o erro é sobre o `imageConfig`.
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
      // O outro lado da mesma moeda: quota estourada, chave inválida, provider fora do ar — repetir
      // não conserta e dobra o custo do que já falhou.
      generateContent.mockRejectedValue(new Error('RESOURCE_EXHAUSTED: quota'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).rejects.toThrow('RESOURCE_EXHAUSTED');
      expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('NÃO paga uma segunda chamada num INVALID_ARGUMENT genérico sem menção ao campo (#487)', async () => {
      // Este era o defeito: a regex antiga casava `INVALID_ARGUMENT` sozinho, e esse termo cobre
      // TODO erro 400 do Gemini — inclusive foto que o modelo não processa, que não tem nada a ver
      // com o `imageConfig`. Cada retry nesse caso é uma segunda imagem PAGA (~US$0,13) fadada a
      // falhar pelo mesmo motivo. A asserção que importa é a CONTAGEM de chamadas, não o que a
      // função devolve — um teste que só checasse o retorno passaria mesmo pagando duas vezes.
      generateContent.mockRejectedValue(new Error('INVALID_ARGUMENT: Unable to process input image'));

      await expect(
        generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
      ).rejects.toThrow('INVALID_ARGUMENT');
      expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('degrada mesmo quando o campo rejeitado vem em snake_case (#487)', async () => {
      // A incerteza que travou o conserto original: erros de "campo desconhecido" do Google podem
      // ecoar tanto a chave JSON que o SDK manda (`imageConfig`, camelCase) quanto o nome do campo
      // no proto (`image_config`, snake_case). Sem essa cobertura, a correção do teste anterior
      // quebraria o reveal de verdade sempre que a API respondesse na segunda grafia.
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
      // `vision.ts` passa o tipo de verdade (jpeg/png/webp). Anunciar JPEG para um PNG é errar o
      // primeiro passo PAGO do funil, com a foto do tutor já enviada.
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
      // O modelo pode fatiar a resposta. Parsear só a primeira parte dá JSON inválido a partir de
      // uma resposta que estava correta — e a geração morre com a foto já paga.
      generateContent.mockResolvedValue(textResponse(['{"species":', '"dog"}']));

      await expect(geminiVisionJson('analise', 'foto')).resolves.toEqual({ species: 'dog' });
    });

    it('reporta o consumo de tokens — é o que alimenta o monitoramento de gasto', async () => {
      const onUsage = jest.fn();
      // O total NÃO é a soma: o `totalTokenCount` do Gemini inclui os tokens de raciocínio, e o
      // modelo de visão é thinking. Uma fixture com 10+3=13 deixaria passar um código que
      // recalculasse o total somando — e o relatório de gasto subnotificaria em silêncio.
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
