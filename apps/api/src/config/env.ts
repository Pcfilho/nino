import { z } from 'zod';

import { CHAT_MODEL_IDS } from '../modules/chat/chat-provider.registry';

export { copyResolvedEnvironment, MANAGED_SECRET_ENV_NAMES, resolveSecretReferences } from './secrets';
export type { SecretManagerPort } from './secrets';

export const DEFAULT_GENERATION_VISION_MODEL = 'gemini-3-flash-preview';
export const DEFAULT_DRPET_MODEL = 'gemini-3-flash-preview';

export const DEFAULT_GENERATION_HTTP_TIMEOUT_MS = 45_000;
export const DEFAULT_GENERATION_STALL_TIMEOUT_MS = 10 * 60_000;

const DRPET_MODEL_FIELD = z.enum(CHAT_MODEL_IDS).default(DEFAULT_DRPET_MODEL);

export const drpetModelEnvSchema = z.object({ DRPET_MODEL: DRPET_MODEL_FIELD });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),
  PUBLIC_API_ORIGIN: z.url().default('http://localhost:8080'),
  DATABASE_URL: z.string().default('postgres://nino:nino@localhost:5432/nino'),
  GENERATION_MODE: z.enum(['stub', 'real']).default('stub'),
  APP_CHECK_ENABLED: z.stringbool().default(true),
  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  APP_CHECK_DEV_BYPASS_TOKEN: z.string().min(32).optional(),
  GENERATION_THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  GENERATION_THROTTLE_LIMIT: z.coerce.number().int().positive().default(3),
  GENERATION_DAILY_SESSION_LIMIT: z.coerce.number().int().positive().default(3),
  GENERATION_DAILY_GLOBAL_LIMIT: z.coerce.number().int().positive().default(25),
  GENERATION_DAILY_ACQUISITION_RESERVE: z.coerce.number().int().positive().default(15),
  GENERATION_DAILY_REGENERATION_LIMIT: z.coerce.number().int().positive().default(10),
  GENERATION_DAILY_PRO_FULL_LIMIT: z.coerce.number().int().positive().default(20),
  GENERATION_TEST_HOOKS_ENABLED: z.stringbool().default(false),
  GENERATION_CAMPAIGN_TTL_MS: z.coerce.number().int().positive().default(30_000),
  GENERATION_QC_MIN_DIMENSION: z.coerce.number().int().positive().default(256),
  GENERATION_QC_RETRY_BACKOFF_MS: z.coerce.number().int().nonnegative().default(1_000),
  GENERATION_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(DEFAULT_GENERATION_HTTP_TIMEOUT_MS),
  GENERATION_STALL_TIMEOUT_MS: z.coerce.number().int().positive().default(DEFAULT_GENERATION_STALL_TIMEOUT_MS),
  ANONYMOUS_GENERATION_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  GENERATION_INPUT_RETENTION_DAYS: z.coerce.number().int().positive().default(7),
  RECRAFT_LOW_BALANCE_THRESHOLD: z.coerce.number().int().positive().default(200),
  RECRAFT_BALANCE_TTL_MS: z.coerce.number().int().positive().default(15 * 60_000),
  STORAGE_SWEEP_BATCH_SIZE: z.coerce.number().int().positive().default(200),
  STORAGE_SWEEP_EXPIRY_BATCH_SIZE: z.coerce.number().int().positive().default(50),
  STORAGE_SWEEP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  GENERATION_VISION_MODEL: z.string().min(1).default(DEFAULT_GENERATION_VISION_MODEL),
  GOOGLE_API_KEY: z.string().optional(),
  RECRAFT_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  REVENUECAT_WEBHOOK_AUTHORIZATION: z.string().min(16).optional(),
  DRPET_MODEL: DRPET_MODEL_FIELD,
  DRPET_THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  DRPET_THROTTLE_LIMIT: z.coerce.number().int().positive().default(6),
  DRPET_DAILY_MESSAGE_LIMIT_FREE: z.coerce.number().int().positive().default(3),
  DRPET_DAILY_MESSAGE_LIMIT_PRO: z.coerce.number().int().positive().default(30),
  DRPET_DAILY_GLOBAL_LIMIT: z.coerce.number().int().positive().default(100),
  DRPET_KILL_SWITCH: z.stringbool().default(false),
  DRPET_INPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.5),
  DRPET_CACHED_INPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.05),
  DRPET_OUTPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(3),
  STORAGE_EMULATOR_HOST: z.url({ protocol: /^https?$/ }).optional(),
  GCS_BUCKET: z.string().default('nino-assets'),
  GCS_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().max(604_800).default(3600),
  STORAGE_DRIVER: z.enum(['memory', 'fake-gcs', 'gcs']).default('memory'),
  POSTHOG_API_KEY: z.string().optional(),
  POSTHOG_HOST: z.url().default('https://us.i.posthog.com'),
  GENERATION_VISION_COST_USD: z.coerce.number().nonnegative().default(0.002),
  GENERATION_VISION_INPUT_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.30),
  GENERATION_VISION_OUTPUT_USD_PER_MILLION: z.coerce.number().nonnegative().default(2.50),
  GENERATION_IMAGE_PRO_COST_USD: z.coerce.number().nonnegative().default(0.134),
  GENERATION_IMAGE_FLASH_COST_USD: z.coerce.number().nonnegative().default(0.039),
  GENERATION_CUTOUT_COST_USD: z.coerce.number().nonnegative().default(0.04),
  CLERK_JWT_KEY: z.string().min(1).optional(),
  CLERK_SECRET_KEY: z.string().min(1).optional(),
  CLERK_AUTHORIZED_PARTIES: z.string().min(1).optional(),
  CLERK_AUTH_DEV_BYPASS_TOKEN: z.string().min(32).optional(),
  CLERK_AUTH_DEV_USER_ID: z.string().min(1).optional(),
}).superRefine((env, ctx) => {
  if (env.APP_CHECK_ENABLED && !env.FIREBASE_PROJECT_ID) {
    ctx.addIssue({
      code: 'custom',
      path: ['FIREBASE_PROJECT_ID'],
      message:
        'FIREBASE_PROJECT_ID is required when APP_CHECK_ENABLED=true so App Check tokens can be verified',
    });
  }
  if (env.NODE_ENV === 'production' && !env.APP_CHECK_ENABLED) {
    ctx.addIssue({ code: 'custom', path: ['APP_CHECK_ENABLED'], message: 'App Check is mandatory in production' });
  }
  if (env.NODE_ENV === 'production' && env.APP_CHECK_DEV_BYPASS_TOKEN) {
    ctx.addIssue({ code: 'custom', path: ['APP_CHECK_DEV_BYPASS_TOKEN'], message: 'dev bypass is forbidden in production' });
  }
  if (env.GENERATION_MODE === 'real' && !env.APP_CHECK_ENABLED) {
    ctx.addIssue({ code: 'custom', path: ['GENERATION_MODE'], message: 'real generation requires App Check' });
  }
  if (env.GENERATION_DAILY_ACQUISITION_RESERVE > env.GENERATION_DAILY_GLOBAL_LIMIT) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_DAILY_ACQUISITION_RESERVE'],
      message: 'acquisition reserve must not exceed global limit',
    });
  }
  if (
    env.GENERATION_DAILY_REGENERATION_LIMIT >
    env.GENERATION_DAILY_GLOBAL_LIMIT - env.GENERATION_DAILY_ACQUISITION_RESERVE
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_DAILY_REGENERATION_LIMIT'],
      message: 'regeneration limit must not exceed global limit minus acquisition reserve',
    });
  }
  if (env.NODE_ENV === 'production') {
    const origin = new URL(env.PUBLIC_API_ORIGIN);
    const isLoopback = ['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'].includes(origin.hostname);
    if (isLoopback) {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_API_ORIGIN'],
        message:
          'PUBLIC_API_ORIGIN must be the public origin in production (localhost would ship dead links to tutors)',
      });
    }
    if (origin.protocol !== 'https:') {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_API_ORIGIN'],
        message: 'PUBLIC_API_ORIGIN must use https in production (the share token travels in the URL)',
      });
    }
  }
  if (env.NODE_ENV === 'production' && env.STORAGE_EMULATOR_HOST) {
    ctx.addIssue({
      code: 'custom',
      path: ['STORAGE_EMULATOR_HOST'],
      message: 'storage emulator is forbidden in production',
    });
  }
  if (env.NODE_ENV === 'production' && env.GENERATION_TEST_HOOKS_ENABLED) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_TEST_HOOKS_ENABLED'],
      message: 'generation test hooks are forbidden in production',
    });
  }
  if (env.NODE_ENV === 'production' && (env.CLERK_AUTH_DEV_BYPASS_TOKEN || env.CLERK_AUTH_DEV_USER_ID)) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_AUTH_DEV_BYPASS_TOKEN'], message: 'Clerk dev bypass is forbidden in production' });
  }
  if (Boolean(env.CLERK_AUTH_DEV_BYPASS_TOKEN) !== Boolean(env.CLERK_AUTH_DEV_USER_ID)) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_AUTH_DEV_BYPASS_TOKEN'], message: 'Clerk dev bypass token and user id must be configured together' });
  }
  if (env.NODE_ENV === 'production' && !env.CLERK_JWT_KEY && !env.CLERK_SECRET_KEY) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_JWT_KEY'], message: 'Clerk JWT key or secret key is required in production' });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
