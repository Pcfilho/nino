import { ServiceUnavailableException } from '@nestjs/common';

import { AnthropicChatProvider } from './anthropic-chat.provider';
import { GeminiChatProvider } from './gemini-chat.provider';
import { chatProviderKind } from './chat-provider.registry';
import type { ChatProvider } from './chat-provider.port';

type ChatConfig = { get(key: string, defaultValue?: string): string | undefined };

/** Resolves the provider exclusively from the allowlisted DRPET_MODEL registry. */
export function createChatProvider(config: ChatConfig): ChatProvider {
  const model = config.get('DRPET_MODEL');
  if (!model) {
    return { complete: () => Promise.reject(new ServiceUnavailableException('Dr. Pet is not configured')) };
  }
  if (chatProviderKind(model) === 'gemini') {
    const apiKey = config.get('GOOGLE_API_KEY');
    if (apiKey) return new GeminiChatProvider(apiKey, model);
  } else if (chatProviderKind(model) === 'anthropic') {
    const apiKey = config.get('ANTHROPIC_API_KEY');
    if (apiKey) return new AnthropicChatProvider(apiKey, model);
  }
  return { complete: () => Promise.reject(new ServiceUnavailableException('Dr. Pet is not configured')) };
}
