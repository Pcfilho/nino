import { Storage } from '@google-cloud/storage';

import type { StoragePort, StoredObject } from './storage.port';

export interface GcsClientPort {
  save(
    bucket: string,
    key: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<void>;
  download(
    bucket: string,
    key: string,
  ): Promise<StoredObject>;
  delete(bucket: string, key: string): Promise<void>;
  signedReadUrl(bucket: string, key: string, ttlSeconds: number): Promise<string>;
}

class GoogleGcsClient implements GcsClientPort {
  private readonly storage = new Storage();

  async save(
    bucket: string,
    key: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<void> {
    await this.storage.bucket(bucket).file(key).save(bytes, {
      contentType,
      resumable: false,
      validation: 'crc32c',
    });
  }

  async download(bucket: string, key: string) {
    const file = this.storage.bucket(bucket).file(key);
    const [[bytes], [metadata]] = await Promise.all([file.download(), file.getMetadata()]);
    return {
      bytes,
      contentType: metadata.contentType ?? 'application/octet-stream',
    };
  }

  async delete(bucket: string, key: string) {
    await this.storage.bucket(bucket).file(key).delete({ ignoreNotFound: true });
  }

  async signedReadUrl(bucket: string, key: string, ttlSeconds: number) {
    const [url] = await this.storage.bucket(bucket).file(key).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + ttlSeconds * 1000,
    });
    return url;
  }
}

export class GcsStorage implements StoragePort {
  constructor(
    private readonly bucket: string,
    private readonly signedUrlTtlSeconds: number,
    private readonly client: GcsClientPort = new GoogleGcsClient(),
  ) {}

  async put(key: string, bytes: Buffer, contentType: string): Promise<string> {
    await this.client.save(this.bucket, key, bytes, contentType);
    return `gs://${this.bucket}/${key}`;
  }

  owns(ref: string): boolean {
    return ref.startsWith(`gs://${this.bucket}/`);
  }

  async read(ref: string) {
    return this.client.download(this.bucket, this.keyFrom(ref));
  }

  async delete(ref: string) {
    await this.client.delete(this.bucket, this.keyFrom(ref));
  }

  async deliveryUrl(ref: string) {
    return this.client.signedReadUrl(
      this.bucket,
      this.keyFrom(ref),
      this.signedUrlTtlSeconds,
    );
  }

  canonicalRef(ref: string): string | null {
    if (this.owns(ref)) return ref;
    try {
      const url = new URL(ref);
      let encodedKey: string | undefined;
      if (url.hostname === 'storage.googleapis.com') {
        const prefix = `/${this.bucket}/`;
        if (url.pathname.startsWith(prefix)) encodedKey = url.pathname.slice(prefix.length);
      } else if (url.hostname === `${this.bucket}.storage.googleapis.com`) {
        encodedKey = url.pathname.slice(1);
      }
      if (!encodedKey) return null;
      return `gs://${this.bucket}/${decodeURIComponent(encodedKey)}`;
    } catch {
      return null;
    }
  }

  private keyFrom(ref: string): string {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    const key = ref.slice(`gs://${this.bucket}/`.length);
    if (!key) throw new Error('storage reference has no object key');
    return key;
  }
}
