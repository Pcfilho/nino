import type { ConfigService } from '@nestjs/config';

import { GcsStorage } from './cloud-storage';
import { FakeGcsStorage } from './gcs.storage';
import { createStorage } from './storage.factory';

function config(values: Record<string, unknown>): ConfigService {
  return {
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
  } as ConfigService;
}

describe('createStorage', () => {
  it('seleciona fake-gcs explicitamente em desenvolvimento', () => {
    expect(
      createStorage(
        config({
          NODE_ENV: 'development',
          GENERATION_MODE: 'real',
          STORAGE_DRIVER: 'fake-gcs',
          STORAGE_EMULATOR_HOST: 'http://localhost:4443',
          GCS_BUCKET: 'nino-assets',
        }),
      ),
    ).toBeInstanceOf(FakeGcsStorage);
  });

  it('exige endpoint explícito ao selecionar fake-gcs', () => {
    expect(() =>
      createStorage(
        config({
          NODE_ENV: 'development',
          GENERATION_MODE: 'real',
          STORAGE_DRIVER: 'fake-gcs',
          GCS_BUCKET: 'nino-assets',
        }),
      ),
    ).toThrow('fake-gcs requires STORAGE_EMULATOR_HOST');
  });

  it('seleciona GCS autenticado em produção', () => {
    expect(
      createStorage(
        config({
          NODE_ENV: 'production',
          GENERATION_MODE: 'real',
          STORAGE_DRIVER: 'gcs',
          GCS_BUCKET: 'nino-assets',
        }),
      ),
    ).toBeInstanceOf(GcsStorage);
  });

  it.each(['memory', 'fake-gcs'])('falha no boot quando geração real de produção aponta para %s', (driver) => {
    expect(() =>
      createStorage(
        config({
          NODE_ENV: 'production',
          GENERATION_MODE: 'real',
          STORAGE_DRIVER: driver,
        }),
      ),
    ).toThrow('production real generation requires STORAGE_DRIVER=gcs');
  });
});
