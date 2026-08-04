import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { systemPrompts } from '../../db/schema/system-prompts';
import type { PromptKey } from './prompt-registry.defaults';
import type { PromptRegistryRepositoryPort } from './prompt-registry.repository.port';

@Injectable()
export class PromptRegistryRepository implements PromptRegistryRepositoryPort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findActive(key: PromptKey) {
    const rows = await this.db
      .select({ key: systemPrompts.key, version: systemPrompts.version, content: systemPrompts.content })
      .from(systemPrompts)
      .where(and(eq(systemPrompts.key, key), eq(systemPrompts.isActive, true)))
      .limit(1);
    return rows[0] ?? null;
  }
}
