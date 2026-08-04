import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BillingModule } from '../billing/billing.module';
import { GenerationModule } from '../generation/generation.module';
import { CHAT_PROVIDER, type ChatProvider } from './chat-provider.port';
import { createChatProvider } from './chat-provider.factory';
import { CHAT_QUEUE, InProcessChatQueue } from './chat-queue.port';
import { ChatController } from './chat.controller';
import { ChatRepository } from './chat.repository';
import { CHAT_REPOSITORY } from './chat.repository.port';
import { ChatService } from './chat.service';
import { ChatThrottleGuard } from './chat-throttle.guard';

@Module({
  imports: [BillingModule, GenerationModule],
  controllers: [ChatController],
  providers: [
    ChatService,
    ChatThrottleGuard,
    ChatRepository,
    { provide: CHAT_REPOSITORY, useExisting: ChatRepository },
    // Mesmo adapter inicial da geração; produção troca por Cloud Tasks conforme ADR 0005.
    { provide: CHAT_QUEUE, useClass: InProcessChatQueue },
    {
      provide: CHAT_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ChatProvider => createChatProvider(config),
    },
  ],
})
export class ChatModule {}
