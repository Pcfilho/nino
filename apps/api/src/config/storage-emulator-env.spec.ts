import { Storage } from '@google-cloud/storage';
import { ConfigModule } from '@nestjs/config';

import { validateEnv } from './env';

describe('production GCS environment', () => {
  const originalEnvironment = { ...process.env };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnvironment)) delete process.env[key];
    }
    Object.assign(process.env, originalEnvironment);
  });

  it('keeps the emulator variable absent and resolves the authenticated Google endpoint', async () => {
    delete process.env.STORAGE_EMULATOR_HOST;

    await ConfigModule.forRoot({
      ignoreEnvFile: true,
      ignoreEnvVars: true,
      validate: (input) => validateEnv({
        ...input,
        NODE_ENV: 'production',
        GENERATION_MODE: 'real',
        STORAGE_DRIVER: 'gcs',
        APP_CHECK_ENABLED: 'true',
        FIREBASE_PROJECT_ID: 'nino-production',
        CLERK_JWT_KEY: 'test-public-key',
        // Obrigatória em produção: sem ela o link da carteira nasce apontando para localhost.
        PUBLIC_API_ORIGIN: 'https://api.nino.app',
      }),
    });

    expect(process.env.STORAGE_EMULATOR_HOST).toBeUndefined();

    const client = new Storage();
    expect(client.apiEndpoint).toBe('https://storage.googleapis.com');
    expect(client.baseUrl).toBe('https://storage.googleapis.com/storage/v1');
    expect(client.customEndpoint).toBe(false);
  });
});
