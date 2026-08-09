import { Module } from '@nestjs/common';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import { ThrottlerModule } from '@nestjs/throttler';

import { validateEnv } from './config/env';
import { DrizzleModule } from './db/drizzle.module';
import { DietsModule } from './modules/diets/diets.module';
import { DailyDigestModule } from './modules/daily-digest/daily-digest.module';
import { HealthController } from './health/health.controller';
import { GenerationModule } from './modules/generation/generation.module';
import { ImmunizationsModule } from './modules/immunizations/immunizations.module';
import { MedicationsModule } from './modules/medications/medications.module';
import { MedicalRecordsModule } from './modules/medical-records/medical-records.module';
import { NinoEvolutionModule } from './modules/nino-evolution/nino-evolution.module';
import { PetsModule } from './modules/pets/pets.module';
import { ProviderBalanceModule } from './modules/provider-balance/provider-balance.module';
import { SpendModule } from './modules/spend/spend.module';
import { PetHealthExportModule } from './modules/pet-health-export/pet-health-export.module';
import { ClerkAuthGuard } from './auth/clerk-auth.guard';
import { WeightsModule } from './modules/weights/weights.module';
import { ChatModule } from './modules/chat/chat.module';
import { BillingModule } from './modules/billing/billing.module';
import { createPinoRequestId } from './http/request-id';
import { anonSessionIdLogProps } from './http/anon-session';
import { AccountModule } from './modules/account/account.module';
import { StorageRetentionModule } from './modules/storage-retention/storage-retention.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'generation',
            ttl: config.get<number>('GENERATION_THROTTLE_TTL_MS', 60_000),
            limit: config.get<number>('GENERATION_THROTTLE_LIMIT', 3),
          },
          {
            name: 'drpet',
            ttl: config.get<number>('DRPET_THROTTLE_TTL_MS', 60_000),
            limit: config.get<number>('DRPET_THROTTLE_LIMIT', 6),
          },
          { name: 'public', ttl: 60_000, limit: 30 },
        ],
      }),
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        genReqId: createPinoRequestId,
        customProps: (req) => anonSessionIdLogProps(req),
        redact: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers.x-firebase-appcheck',
        ],
        transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
      },
    }),
    DrizzleModule,
    DietsModule,
    DailyDigestModule,
    GenerationModule,
    PetsModule,
    PetHealthExportModule,
    ImmunizationsModule,
    MedicationsModule,
    MedicalRecordsModule,
    NinoEvolutionModule,
    WeightsModule,
    ChatModule,
    BillingModule,
    AccountModule,
    StorageRetentionModule,
    ProviderBalanceModule,
    SpendModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ClerkAuthGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
  ],
})
export class AppModule {}
