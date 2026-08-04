import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostHog } from 'posthog-node';

@Injectable()
export class GenerationAnalyticsService implements OnModuleDestroy {
  private readonly client: PostHog | null;

  constructor(config: ConfigService) {
    const key = config.get<string>('POSTHOG_API_KEY');
    this.client = key ? new PostHog(key, { host: config.get<string>('POSTHOG_HOST') }) : null;
  }

  track(
    identity: { userId?: string | null; anonSessionId?: string | null },
    event: string,
    properties: Record<string, unknown> = {},
  ): void {
    const distinctId = identity.userId ?? identity.anonSessionId;
    if (!distinctId) return;
    try {
      this.client?.capture({
        distinctId,
        event,
        properties: {
          ...properties,
          ...(identity.userId ? { user_id: identity.userId } : {}),
          ...(identity.anonSessionId ? { anon_session_id: identity.anonSessionId } : {}),
        },
      });
    } catch {
      // Métricas são best-effort e nunca podem interromper a geração.
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.shutdown();
  }
}
