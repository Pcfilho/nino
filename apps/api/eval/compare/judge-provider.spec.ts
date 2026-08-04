/**
 * Cerca central da #217: "chama o judge de OUTRO fornecedor" precisa ser provado no ARGUMENTO que
 * chega no SDK — não só "alguma coisa foi chamada". Mocka o `@anthropic-ai/sdk` (o cliente HTTP do
 * judge) no mesmo nível que `gemini-chat.provider.spec.ts` já mocka `geminiClient`, e lê o `model`
 * que efetivamente chegou em `messages.create`.
 */
const create = jest.fn();
jest.mock('@anthropic-ai/sdk', () =>
  jest.fn().mockImplementation((options: { apiKey: string }) => ({
    __apiKey: options.apiKey,
    messages: { create },
  })),
);

import { createJudgeProvider, JUDGE_MODEL } from './judge-provider';

describe('createJudgeProvider', () => {
  beforeEach(() => create.mockReset());

  it('escolhe o Haiku (anthropic) como judge para um modelo sob teste gemini — cross-vendor de verdade', async () => {
    const judge = createJudgeProvider('gemini-3-flash-preview', 'sk-ant-teste');

    expect(judge.vendor).toBe('anthropic');
    expect(judge.model).toBe(JUDGE_MODEL);
    expect(JUDGE_MODEL).not.toMatch(/gemini/i);

    create.mockResolvedValue({
      model: JUDGE_MODEL,
      content: [{ type: 'text', text: '{"tom":8,"complianceCfmv":9,"groundedness":7,"reason":"ok"}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    await judge.provider.complete({ system: 'rubrica', healthContext: '{}', messages: [{ role: 'user', content: 'avalie' }] });

    // O argumento REAL que chega no cliente HTTP do fornecedor — não só "foi chamado".
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ model: JUDGE_MODEL }),
    );
    const [[call]] = create.mock.calls;
    expect(call.model).not.toBe('gemini-3-flash-preview');
    expect(call.model).not.toBe('gemini-3.1-flash-lite');
  });

  it('recusa julgar um modelo sob teste que é do MESMO fornecedor do judge (guarda contra apagar a cerca)', () => {
    // Simula alguém trocando o modelo sob teste para o próprio judge — cenário em que a #217
    // deixaria de existir se o guard não existisse.
    expect(() => createJudgeProvider(JUDGE_MODEL, 'sk-ant-teste')).toThrow(/ambos do fornecedor/i);
    expect(create).not.toHaveBeenCalled();
  });

  it('recusa um modelo sob teste fora da allowlist em vez de adivinhar um vendor', () => {
    expect(() => createJudgeProvider('modelo-inexistente', 'sk-ant-teste')).toThrow(/allowlist/i);
  });

  it('falha alto quando falta ANTHROPIC_API_KEY, em vez de pular o judge em silêncio (#477)', () => {
    expect(() => createJudgeProvider('gemini-3-flash-preview', undefined)).toThrow(/ANTHROPIC_API_KEY/);
    expect(create).not.toHaveBeenCalled();
  });
});
