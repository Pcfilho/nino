import { ThinkingLevel } from '@google/genai';

const generateContent = jest.fn();
jest.mock('../../lib/gemini', () => ({ geminiClient: jest.fn(() => ({ models: { generateContent } })) }));

import { GeminiChatProvider } from './gemini-chat.provider';

describe('GeminiChatProvider', () => {
  it('uses low thinking and a cacheable, stable prefix while reporting all billable usage', async () => {
    generateContent.mockResolvedValue({
      modelVersion: 'gemini-3-flash-preview',
      candidates: [{ content: { parts: [{ text: 'Resposta segura.' }] } }],
      usageMetadata: { promptTokenCount: 3500, candidatesTokenCount: 500, thoughtsTokenCount: 50, cachedContentTokenCount: 3000 },
    });
    const provider = new GeminiChatProvider('paid-key', 'gemini-3-flash-preview');

    await expect(provider.complete({
      system: 'PROMPT REGISTRY ESTÁTICO',
      healthContext: '{"pet":"Nino"}',
      messages: [{ role: 'assistant', content: 'histórico' }, { role: 'user', content: 'nova mensagem' }],
    })).resolves.toEqual({
      content: 'Resposta segura.', modelId: 'gemini-3-flash-preview',
      usage: { inputTokens: 3500, outputTokens: 550, thinkingTokens: 50, cachedTokens: 3000 },
    });

    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({ thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
      contents: [
        expect.objectContaining({ parts: [{ text: expect.stringContaining('{"pet":"Nino"}') }] }),
        expect.objectContaining({ role: 'model', parts: [{ text: 'histórico' }] }),
        expect.objectContaining({ role: 'user', parts: [{ text: 'nova mensagem' }] }),
      ],
    }));
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({ systemInstruction: 'PROMPT REGISTRY ESTÁTICO' }),
    }));
  });

  it('não manda `seed` quando o caller não passou (produção nunca passa) — só o harness comparativo do #217 usa', async () => {
    generateContent.mockClear();
    generateContent.mockResolvedValue({
      modelVersion: 'gemini-3-flash-preview',
      candidates: [{ content: { parts: [{ text: 'ok' }] } }],
      usageMetadata: {},
    });
    const provider = new GeminiChatProvider('paid-key', 'gemini-3-flash-preview');
    await provider.complete({ system: 's', healthContext: 'h', messages: [] });

    const [[call]] = generateContent.mock.calls;
    expect(call.config).not.toHaveProperty('seed');
  });

  it('encaminha `seed` para o config REAL do Gemini quando o harness comparativo (#217) o passa', async () => {
    generateContent.mockClear();
    generateContent.mockResolvedValue({
      modelVersion: 'gemini-3-flash-preview',
      candidates: [{ content: { parts: [{ text: 'ok' }] } }],
      usageMetadata: {},
    });
    const provider = new GeminiChatProvider('paid-key', 'gemini-3-flash-preview', 42);
    await provider.complete({ system: 's', healthContext: 'h', messages: [] });

    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({ seed: 42 }),
    }));
  });
});
