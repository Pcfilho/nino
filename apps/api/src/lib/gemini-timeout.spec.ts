const REAL_FETCH = global.fetch;

function hangingFetch(): jest.Mock {
  return jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal!.reason);
        });
      }),
  );
}

describe('lib/gemini — teto de rede real do SDK (#491)', () => {
  beforeEach(() => {
    jest.resetModules();
    process.env.GOOGLE_API_KEY = 'chave-de-teste';
    process.env.GENERATION_HTTP_TIMEOUT_MS = '20';
    global.fetch = hangingFetch() as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = REAL_FETCH;
    delete process.env.GENERATION_HTTP_TIMEOUT_MS;
    jest.resetModules();
  });

  it('aborta uma chamada de visão pendurada em vez de deixar o job preso para sempre', async () => {
    const { geminiVisionJson } = await import('./gemini');

    await expect(geminiVisionJson('analise', 'foto')).rejects.toThrow(/abort/i);
  });

  it('aborta uma chamada de retrato pendurada — mesmo client, mesmo teto', async () => {
    const { generatePortrait } = await import('./gemini');

    await expect(
      generatePortrait({ photoBase64: 'f', styleRefBase64: 's', prompt: 'p' }),
    ).rejects.toThrow(/abort/i);
  });
});
