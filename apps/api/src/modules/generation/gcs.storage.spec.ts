import { FakeGcsStorage } from './gcs.storage';

describe('FakeGcsStorage', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('put faz upload e resolve pra url pública baseUrl/bucket/key', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;

    const storage = new FakeGcsStorage('http://bucket.host', 'nino-assets');

    const url = await storage.put('jobs/x/heroi.png', Buffer.from('AAA'), 'image/png');

    expect(url).toBe('http://bucket.host/nino-assets/jobs/x/heroi.png');

    const uploadCall = fetchMock.mock.calls.find(([input]) =>
      String(input).includes('/upload/storage/v1/b/'),
    );
    expect(uploadCall).toBeDefined();
    const [uploadUrl, uploadInit] = uploadCall as [string, RequestInit];
    expect(uploadUrl).toContain(
      '/upload/storage/v1/b/nino-assets/o?uploadType=media&name=jobs%2Fx%2Fheroi.png',
    );
    expect(uploadInit.method).toBe('POST');
  });

  it('ensureBucket faz POST em /storage/v1/b apenas uma vez mesmo com múltiplos put', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;

    const storage = new FakeGcsStorage('http://bucket.host', 'nino-assets');

    await storage.put('jobs/x/a.png', Buffer.from('AAA'), 'image/png');
    await storage.put('jobs/x/b.png', Buffer.from('BBB'), 'image/png');

    const bucketCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/storage/v1/b?'),
    );
    expect(bucketCalls).toHaveLength(1);
  });

  it('rejeita quando o upload responde não-ok', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200 }) // ensureBucket
      .mockResolvedValueOnce({ ok: false, status: 500 }); // upload
    global.fetch = fetchMock as unknown as typeof fetch;

    const storage = new FakeGcsStorage('http://bucket.host', 'nino-assets');

    await expect(storage.put('jobs/x/heroi.png', Buffer.from('AAA'), 'image/png')).rejects.toThrow();
  });

  it('owns reconhece URL do próprio bucket e rejeita URL arbitrária (SSRF)', () => {
    const storage = new FakeGcsStorage('http://bucket.host', 'nino-assets');

    expect(storage.owns('http://bucket.host/nino-assets/jobs/x/heroi.png')).toBe(true);
    expect(storage.owns('http://127.0.0.1:9999/internal-secret')).toBe(false);
    expect(storage.owns('http://bucket.host/outro-bucket/jobs/x')).toBe(false);
  });

  it('remove de fato o objeto do bucket e aceita repetição idempotente', async () => {
    const objects = new Map<string, Buffer>();
    global.fetch = jest.fn(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/storage/v1/b') {
        return { ok: true, status: 200 } as Response;
      }
      if (url.pathname === '/upload/storage/v1/b/nino-assets/o') {
        objects.set(url.searchParams.get('name')!, Buffer.from(init?.body as Uint8Array));
        return { ok: true, status: 200 } as Response;
      }
      if (init?.method === 'DELETE') {
        const key = decodeURIComponent(url.pathname.split('/o/')[1] ?? '');
        const existed = objects.delete(key);
        return { ok: existed, status: existed ? 204 : 404 } as Response;
      }
      const key = decodeURIComponent(url.pathname.replace('/nino-assets/', ''));
      const bytes = objects.get(key);
      return {
        ok: bytes != null,
        status: bytes ? 200 : 404,
        arrayBuffer: async () => bytes,
        headers: { get: () => 'image/jpeg' },
      } as unknown as Response;
    }) as typeof fetch;
    const storage = new FakeGcsStorage('http://bucket.host', 'nino-assets');
    const ref = await storage.put('jobs/x/input', Buffer.from('foto'), 'image/jpeg');

    await storage.delete(ref);
    await storage.delete(ref);

    await expect(storage.read(ref)).rejects.toThrow('HTTP 404');
  });
});
