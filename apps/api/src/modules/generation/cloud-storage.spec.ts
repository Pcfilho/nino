import { Storage } from '@google-cloud/storage';

import { GcsStorage, type GcsClientPort } from './cloud-storage';

jest.mock('@google-cloud/storage', () => ({
  Storage: jest.fn().mockImplementation(() => ({
    bucket: jest.fn(() => ({
      file: jest.fn(() => ({
        save: jest.fn().mockResolvedValue(undefined),
        delete: jest.fn().mockResolvedValue(undefined),
        download: jest.fn(),
        getMetadata: jest.fn(),
        getSignedUrl: jest.fn(),
      })),
    })),
  })),
}));

describe('GcsStorage', () => {
  it('usa Application Default Credentials sem keyFilename ou credentials explícitas', async () => {
    const storage = new GcsStorage('nino-assets', 3600);

    await storage.put('jobs/job-1/input', Buffer.from('pet'), 'image/jpeg');

    expect(Storage).toHaveBeenCalledWith();
  });

  it('persiste objeto privado via ADC e devolve referência canônica do bucket', async () => {
    const client: GcsClientPort = {
      save: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn(),
      download: jest.fn(),
      signedReadUrl: jest.fn(),
    };
    const storage = new GcsStorage('nino-assets', 3600, client);

    const ref = await storage.put('jobs/job-1/input', Buffer.from('pet'), 'image/jpeg');

    expect(ref).toBe('gs://nino-assets/jobs/job-1/input');
    expect(client.save).toHaveBeenCalledWith(
      'nino-assets',
      'jobs/job-1/input',
      Buffer.from('pet'),
      'image/jpeg',
    );
  });

  it('lê objetos com ADC e materializa URL V4 temporária sem tornar o bucket público', async () => {
    const client: GcsClientPort = {
      save: jest.fn(),
      delete: jest.fn(),
      download: jest.fn().mockResolvedValue({
        bytes: Buffer.from('pet'),
        contentType: 'image/jpeg',
      }),
      signedReadUrl: jest.fn().mockResolvedValue('https://signed.example/pet'),
    };
    const storage = new GcsStorage('nino-assets', 3600, client);

    await expect(storage.read('gs://nino-assets/jobs/job-1/input')).resolves.toEqual({
      bytes: Buffer.from('pet'),
      contentType: 'image/jpeg',
    });
    await expect(storage.deliveryUrl('gs://nino-assets/jobs/job-1/input')).resolves.toBe(
      'https://signed.example/pet',
    );

    expect(client.download).toHaveBeenCalledWith('nino-assets', 'jobs/job-1/input');
    expect(client.signedReadUrl).toHaveBeenCalledWith(
      'nino-assets',
      'jobs/job-1/input',
      3600,
    );
  });

  it('converte URL V4 do bucket de volta para a referência canônica persistível', () => {
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), delete: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(),
    });

    expect(storage.canonicalRef(
      'https://storage.googleapis.com/nino-assets/jobs/job-1/heroi.png?X-Goog-Signature=abc',
    )).toBe('gs://nino-assets/jobs/job-1/heroi.png');
    expect(storage.canonicalRef('https://storage.googleapis.com/other/jobs/x.png')).toBeNull();
  });

  it('remove o objeto do bucket e aceita repetição idempotente', async () => {
    const objects = new Map<string, { bytes: Buffer; contentType: string }>();
    const client: GcsClientPort = {
      save: jest.fn(async (_bucket, key, bytes, contentType) => {
        objects.set(key, { bytes, contentType });
      }),
      delete: jest.fn(async (_bucket, key) => {
        objects.delete(key);
      }),
      download: jest.fn(async (_bucket, key) => {
        const object = objects.get(key);
        if (!object) throw new Error('storage object not found');
        return object;
      }),
      signedReadUrl: jest.fn(),
    };
    const storage = new GcsStorage('nino-assets', 3600, client);
    const ref = await storage.put('jobs/job-1/input', Buffer.from('pet'), 'image/jpeg');

    await storage.delete(ref);
    await storage.delete(ref);

    await expect(storage.read(ref)).rejects.toThrow('storage object not found');
  });
});
