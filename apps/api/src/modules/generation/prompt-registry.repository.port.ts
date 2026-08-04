import type { PromptKey } from './prompt-registry.defaults';

export interface ActivePrompt {
  key: PromptKey;
  version: string;
  content: string;
}

export interface PromptRegistryRepositoryPort {
  findActive(key: PromptKey): Promise<ActivePrompt | null>;
}

export const PROMPT_REGISTRY_REPOSITORY = Symbol('PROMPT_REGISTRY_REPOSITORY');
