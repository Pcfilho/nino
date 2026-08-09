export type ChatProviderKind = 'gemini' | 'anthropic';

const providerByModel = {
  'gemini-3-flash-preview': 'gemini',
  'gemini-3.1-flash-lite': 'gemini',
  'claude-haiku-4-5': 'anthropic',
} as const satisfies Record<string, ChatProviderKind>;

export const CHAT_MODEL_IDS = Object.keys(providerByModel) as [string, ...string[]];

export function chatProviderKind(model: string): ChatProviderKind | undefined {
  return providerByModel[model as keyof typeof providerByModel];
}
