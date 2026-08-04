import type { StoragePort } from './storage.port';

// Adapter real p/ fake-gcs-server (dev) / GCS (prod, mesma API JSON). Sem SDK — fetch cru.
export class FakeGcsStorage implements StoragePort {
  private bucketReady: Promise<void> | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly bucket: string,
  ) {}

  private ensureBucket(): Promise<void> {
    if (!this.bucketReady) {
      this.bucketReady = this.createBucket();
    }
    return this.bucketReady;
  }

  private async createBucket(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/storage/v1/b?project=nino-local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: this.bucket }),
    });
    if (!res.ok && res.status !== 409) {
      throw new Error(`falha ao criar bucket ${this.bucket}: HTTP ${res.status}`);
    }
  }

  async put(key: string, bytes: Buffer, contentType: string): Promise<string> {
    await this.ensureBucket();

    const uploadUrl = `${this.baseUrl}/upload/storage/v1/b/${this.bucket}/o?uploadType=media&name=${encodeURIComponent(key)}`;
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: new Uint8Array(bytes),
    });
    if (!res.ok) {
      throw new Error(`falha ao subir objeto ${key}: HTTP ${res.status}`);
    }

    return `${this.baseUrl}/${this.bucket}/${key}`;
  }

  owns(url: string): boolean {
    return url.startsWith(`${this.baseUrl}/${this.bucket}/`);
  }

  async read(ref: string) {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    const response = await fetch(ref);
    if (!response.ok) throw new Error(`falha ao ler objeto do fake-gcs: HTTP ${response.status}`);
    return {
      bytes: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    };
  }

  async delete(ref: string) {
    const key = this.keyFrom(ref);
    const response = await fetch(
      `${this.baseUrl}/storage/v1/b/${encodeURIComponent(this.bucket)}/o/${encodeURIComponent(key)}`,
      { method: 'DELETE' },
    );
    if (!response.ok && response.status !== 404) {
      throw new Error(`falha ao apagar objeto ${key} do fake-gcs: HTTP ${response.status}`);
    }
  }

  async deliveryUrl(ref: string) {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    return ref;
  }

  canonicalRef(ref: string) {
    return this.owns(ref) ? ref : null;
  }

  private keyFrom(ref: string): string {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    const key = ref.slice(`${this.baseUrl}/${this.bucket}/`.length);
    if (!key) throw new Error('storage reference has no object key');
    return key;
  }
}
