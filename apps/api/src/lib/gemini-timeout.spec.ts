/**
 * Cerca da #491 (critério 4) para o lado Gemini, SEM mockar o SDK: `gemini.spec.ts` mocka
 * `@google/genai` inteiro (correto pra testar a lógica de degradação/parse), mas isso também
 * significa que ele NUNCA exercitaria o `httpOptions.timeout` que só o SDK real interpreta — um
 * `geminiClient()` sem teto passaria batido com 100% de cobertura de linha.
 *
 * Aqui a fronteira mockada é a mesma dos outros providers pagos: `global.fetch`. E do jeito que
 * importa — um socket que NUNCA resolve sozinho (só quando o `AbortSignal` interno do SDK aborta),
 * não um `fetch` que resolve na hora. Ver `recraft.spec.ts` pro mesmo padrão do lado Recraft.
 */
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
