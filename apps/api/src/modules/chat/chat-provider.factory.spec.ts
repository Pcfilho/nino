import { AnthropicChatProvider } from './anthropic-chat.provider';
import { createChatProvider } from './chat-provider.factory';
import { GeminiChatProvider } from './gemini-chat.provider';

describe('createChatProvider', () => {
  it('selects Gemini through the default DRPET_MODEL registry entry', () => {
    const provider = createChatProvider({
      get: (key) => ({ DRPET_MODEL: 'gemini-3-flash-preview', GOOGLE_API_KEY: 'paid-google-key' }[key]),
    });
    expect(provider).toBeInstanceOf(GeminiChatProvider);
  });

  it('keeps Anthropic as an explicit model rollback', () => {
    const provider = createChatProvider({
      get: (key, fallback) => ({ DRPET_MODEL: 'claude-haiku-4-5', ANTHROPIC_API_KEY: 'anthropic-key' }[key] ?? fallback),
    });
    expect(provider).toBeInstanceOf(AnthropicChatProvider);
  });

  /**
   * O registry é allowlist: um ID fora dela não pode virar chamada ao provider. `gemini-3.1-pro`
   * chegou a morar no registry e NÃO existe no catálogo vivo — a chamada falharia no provider,
   * independentemente de crédito, e o erro apareceria como problema de IA em vez de configuração.
   */
  it('recusa ID fora da allowlist em vez de tentar adivinhar o provider', () => {
    const provider = createChatProvider({
      get: (key) => ({ DRPET_MODEL: 'gemini-3.1-pro', GOOGLE_API_KEY: 'paid-google-key' }[key]),
    });
    expect(provider).not.toBeInstanceOf(GeminiChatProvider);
    return expect(provider.complete({} as never)).rejects.toThrow('Dr. Pet is not configured');
  });
});
