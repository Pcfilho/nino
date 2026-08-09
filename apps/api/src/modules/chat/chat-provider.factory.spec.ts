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

  it('recusa ID fora da allowlist em vez de tentar adivinhar o provider', () => {
    const provider = createChatProvider({
      get: (key) => ({ DRPET_MODEL: 'gemini-3.1-pro', GOOGLE_API_KEY: 'paid-google-key' }[key]),
    });
    expect(provider).not.toBeInstanceOf(GeminiChatProvider);
    return expect(provider.complete({} as never)).rejects.toThrow('Dr. Pet is not configured');
  });
});
