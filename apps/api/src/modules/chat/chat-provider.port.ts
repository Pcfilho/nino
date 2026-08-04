export interface ChatCompletionInput {
  system: string;
  healthContext: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface ChatCompletion {
  content: string;
  modelId: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    cachedTokens: number;
  };
}

export interface ChatProvider {
  complete(input: ChatCompletionInput): Promise<ChatCompletion>;
}

export const CHAT_PROVIDER = Symbol('CHAT_PROVIDER');
