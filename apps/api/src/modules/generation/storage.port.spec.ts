import { InMemoryStorage, dataUrlToBytes } from './storage.port';

describe('InMemoryStorage', () => {
  it('put resolve pra url baseUrl/key e get retorna o objeto salvo', async () => {
    const storage = new InMemoryStorage('http://bucket.local');

    const url = await storage.put('jobs/x/heroi.png', Buffer.from('AAA'), 'image/png');

    expect(url).toBe('http://bucket.local/jobs/x/heroi.png');
    expect(storage.get('jobs/x/heroi.png')?.contentType).toBe('image/png');
  });

  it('owns reconhece URL do próprio baseUrl e rejeita URL arbitrária (SSRF)', () => {
    const storage = new InMemoryStorage('http://bucket.local');

    expect(storage.owns('http://bucket.local/jobs/x/heroi.png')).toBe(true);
    expect(storage.owns('http://127.0.0.1:9999/internal-secret')).toBe(false);
    expect(storage.owns('http://bucket.local.evil.com/jobs/x')).toBe(false);
  });

  it('remove o objeto do storage e aceita repetição idempotente', async () => {
    const storage = new InMemoryStorage('http://bucket.local');
    const ref = await storage.put('jobs/x/input', Buffer.from('foto'), 'image/jpeg');

    await storage.delete(ref);
    await storage.delete(ref);

    await expect(storage.read(ref)).rejects.toThrow('storage object not found');
  });
});

describe('dataUrlToBytes', () => {
  it('decodifica base64 e extrai o content-type', () => {
    const { bytes, contentType } = dataUrlToBytes('data:image/png;base64,QUFB');

    expect(bytes.toString()).toBe('AAA');
    expect(contentType).toBe('image/png');
  });

  it('lança erro se a string não for uma data-url', () => {
    expect(() => dataUrlToBytes('not-a-data-url')).toThrow();
  });
});
