import { Inject, Injectable, Logger } from '@nestjs/common';

import { EMBEDDED_PROMPTS, type PromptKey, type ResolvedPrompt } from './prompt-registry.defaults';
import { PROMPT_REGISTRY_REPOSITORY, type PromptRegistryRepositoryPort } from './prompt-registry.repository.port';

@Injectable()
export class PromptRegistryService {
  private readonly logger = new Logger(PromptRegistryService.name);

  constructor(@Inject(PROMPT_REGISTRY_REPOSITORY) private readonly repository: PromptRegistryRepositoryPort) {}

  async resolve(key: PromptKey): Promise<ResolvedPrompt> {
    try {
      const active = await this.repository.findActive(key);
      if (active) return { ...active, source: 'database' };
    } catch {
      this.logger.warn({ promptKey: key }, 'prompt registry unavailable; using embedded fallback');
    }
    return { key, ...EMBEDDED_PROMPTS[key], source: 'embedded' };
  }
}
