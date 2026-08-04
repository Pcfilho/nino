import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { GenerationController } from './generation.controller';
import { GenerationRepository } from './generation.repository';
import { GenerationService } from './generation.service';
import { GENERATOR, StubGenerator, type Generator } from './generator.port';
import { PipelineGenerator } from './pipeline/pipeline.generator';
import { AppCheckGuard } from './app-check.guard';
import { GenerationForceThrottleGuard } from './generation-force-throttle.guard';
import { GenerationThrottleGuard } from './generation-throttle.guard';
import { InProcessQueue, QUEUE } from './queue.port';
import { RatingRepository } from './rating.repository';
import { RatingService } from './rating.service';
import { STORAGE, type StoragePort } from './storage.port';
import { createStorage } from './storage.factory';
import { GenerationAnalyticsService } from './generation-analytics.service';
import { PromptRegistryRepository } from './prompt-registry.repository';
import { PROMPT_REGISTRY_REPOSITORY } from './prompt-registry.repository.port';
import { PromptRegistryService } from './prompt-registry.service';
import { GenerationExceptionFilter } from './generation-exception.filter';
import { StorageDeletionModule } from '../storage-retention/storage-deletion.module';
import { ProviderBalanceModule } from '../provider-balance/provider-balance.module';
import { SpendModule } from '../spend/spend.module';
import { GenerationCampaignRepository } from './generation-campaign.repository';
import { GenerationCampaignService } from './generation-campaign.service';

@Module({
  // SpendModule entra porque o teto de gasto da campanha (#399) precisa saber quanto a conta já
  // gastou na janela — imagem E chat, que dividem o mesmo budget (#359).
  imports: [StorageDeletionModule, ProviderBalanceModule, SpendModule],
  controllers: [GenerationController],
  providers: [
    GenerationService,
    GenerationRepository,
    GenerationCampaignRepository,
    GenerationCampaignService,
    RatingService,
    RatingRepository,
    AppCheckGuard,
    GenerationForceThrottleGuard,
    GenerationThrottleGuard,
    GenerationExceptionFilter,
    GenerationAnalyticsService,
    PromptRegistryRepository,
    { provide: PROMPT_REGISTRY_REPOSITORY, useExisting: PromptRegistryRepository },
    PromptRegistryService,
    // GENERATION_MODE=real → pipeline genai/Recraft (API paga); default 'stub' (sem custo).
    // prod troca QUEUE por Cloud Tasks (ADR 0005).
    {
      provide: GENERATOR,
      inject: [ConfigService, PromptRegistryService, STORAGE],
      useFactory: (config: ConfigService, prompts: PromptRegistryService, storage: StoragePort): Generator =>
        config.get<string>('GENERATION_MODE') === 'real'
          ? new PipelineGenerator('pro', {
              vision: config.get<number>('GENERATION_VISION_COST_USD', 0.002),
              visionInputPerMillion: config.get<number>('GENERATION_VISION_INPUT_USD_PER_MILLION', 0.30),
              visionOutputPerMillion: config.get<number>('GENERATION_VISION_OUTPUT_USD_PER_MILLION', 2.50),
              imagePro: config.get<number>('GENERATION_IMAGE_PRO_COST_USD', 0.134),
              imageFlash: config.get<number>('GENERATION_IMAGE_FLASH_COST_USD', 0.039),
              cutout: config.get<number>('GENERATION_CUTOUT_COST_USD', 0.04),
            }, prompts, storage)
          : new StubGenerator(),
    },
    { provide: QUEUE, useClass: InProcessQueue },
    {
      provide: STORAGE,
      inject: [ConfigService],
      useFactory: createStorage,
    },
  ],
  exports: [
    STORAGE,
    PromptRegistryService,
    GenerationService,
    // Exportados para o script de ops `campaign` (#399), que sobe o contexto Nest sem HTTP.
    GenerationCampaignRepository,
    GenerationCampaignService,
  ],
})
export class GenerationModule {}
