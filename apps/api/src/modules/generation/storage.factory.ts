import type { ConfigService } from '@nestjs/config';

import { GcsStorage } from './cloud-storage';
import { FakeGcsStorage } from './gcs.storage';
import { InMemoryStorage, type StoragePort } from './storage.port';

export function createStorage(config: ConfigService): StoragePort {
  const driver = config.get<string>('STORAGE_DRIVER', 'memory');
  const isProductionReal =
    config.get<string>('NODE_ENV') === 'production' &&
    config.get<string>('GENERATION_MODE') === 'real';

  if (isProductionReal && driver !== 'gcs') {
    throw new Error('production real generation requires STORAGE_DRIVER=gcs');
  }

  const bucket = config.get<string>('GCS_BUCKET', 'nino-assets');
  if (driver === 'gcs') {
    return new GcsStorage(
      bucket,
      config.get<number>('GCS_SIGNED_URL_TTL_SECONDS', 3600),
    );
  }
  if (driver === 'fake-gcs') {
    const emulatorHost = config.get<string>('STORAGE_EMULATOR_HOST');
    if (!emulatorHost) throw new Error('fake-gcs requires STORAGE_EMULATOR_HOST');
    return new FakeGcsStorage(
      emulatorHost,
      bucket,
    );
  }
  return new InMemoryStorage('memory://nino');
}
