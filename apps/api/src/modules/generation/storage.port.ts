// Boundary externo: a persistência do output de geração fica atrás de um port.
// InMemory cobre testes, FakeGcs cobre dev/docker e Gcs usa ADC no Cloud Run.
export interface StoredObject {
  bytes: Buffer;
  contentType: string;
}

export interface StoragePort {
  put(key: string, bytes: Buffer, contentType: string): Promise<string>;
  read(ref: string): Promise<StoredObject>;
  delete(ref: string): Promise<void>;
  deliveryUrl(ref: string): Promise<string>;
  canonicalRef(ref: string): string | null;
  // true se `url` pertence a este storage — allowlist contra SSRF (enqueue só aceita
  // data-url OU URL que já é deste storage; qualquer outra URL http(s) é rejeitada).
  owns(url: string): boolean;
}

export const STORAGE = Symbol('STORAGE');

export function resolveDeliveryUrl(storage: StoragePort, ref: string): Promise<string> {
  return storage.owns(ref) ? storage.deliveryUrl(ref) : Promise.resolve(ref);
}

export function dataUrlToBytes(dataUrl: string): { bytes: Buffer; contentType: string } {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error('data-url inválida');
  return { bytes: Buffer.from(m[2], 'base64'), contentType: m[1] };
}

export function isJobInputStorageRef(ref: string, jobId: string): boolean {
  return ref.split('?', 1)[0].endsWith(`/jobs/${jobId}/input`);
}

export class InMemoryStorage implements StoragePort {
  private objs = new Map<string, { bytes: Buffer; contentType: string }>();
  constructor(private readonly baseUrl: string) {}
  async put(key: string, bytes: Buffer, contentType: string): Promise<string> {
    this.objs.set(key, { bytes, contentType });
    return `${this.baseUrl}/${key}`;
  }
  owns(url: string): boolean {
    return url.startsWith(`${this.baseUrl}/`);
  }
  async read(ref: string) {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    const object = this.objs.get(ref.slice(`${this.baseUrl}/`.length));
    if (!object) throw new Error('storage object not found');
    return { bytes: object.bytes, contentType: object.contentType };
  }
  async delete(ref: string) {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    this.objs.delete(ref.slice(`${this.baseUrl}/`.length));
  }
  async deliveryUrl(ref: string) {
    if (!this.owns(ref)) throw new Error('storage reference does not belong to this adapter');
    return ref;
  }
  canonicalRef(ref: string) {
    return this.owns(ref) ? ref : null;
  }
  get(key: string) {
    return this.objs.get(key);
  }
}
