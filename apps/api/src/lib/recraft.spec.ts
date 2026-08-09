import { fetchRecraftCredits, removeBackground } from './recraft';


const REAL_FETCH = global.fetch;

function networkFailure(code: string): TypeError {
  return new TypeError('fetch failed', { cause: new Error(code) });
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('lib/recraft', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.RECRAFT_API_KEY = 'chave-de-teste';
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = REAL_FETCH;
    jest.useRealTimers();
  });

  describe('fetchRecraftCredits', () => {
    it('lê o saldo autenticando com o mesmo Bearer das gerações', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ credits: 1234 }));

      await expect(fetchRecraftCredits()).resolves.toBe(1234);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://external.api.recraft.ai/v1/users/me');
      expect((init as RequestInit).headers).toEqual({ Authorization: 'Bearer chave-de-teste' });
    });

    it('falha alto quando a Recraft responde erro, com o status na mensagem', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 402));

      await expect(fetchRecraftCredits()).rejects.toThrow('Recraft users/me falhou (402)');
    });

    it('recusa uma resposta 200 sem `credits` numérico', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ credits: 'muitos' }));

      await expect(fetchRecraftCredits()).rejects.toThrow('não retornou credits numérico');
    });
  });

  describe('removeBackground', () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0x01, 0x02]);
    const png = Uint8Array.from([0x89, 0x50, 0x01, 0x02]);
    const cutout = jsonResponse({ image: { b64_json: Buffer.from('recorte').toString('base64') } });

    it('decodifica o base64 devolvido pela Recraft como WebP com alpha', async () => {
      fetchMock.mockResolvedValue(cutout);

      const result = await removeBackground(jpeg);

      expect(Buffer.from(result.bytes).toString()).toBe('recorte');
      expect(result.mimeType).toBe('image/webp');
    });

    it('envia os bytes do retrato, e não um corpo vazio', async () => {
      fetchMock.mockResolvedValue(cutout);

      await removeBackground(jpeg);

      const form = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData;
      const sent = new Uint8Array(await (form.get('file') as Blob).arrayBuffer());
      expect(Array.from(sent)).toEqual(Array.from(jpeg));
    });

    it('envia o arquivo com o mime farejado dos bytes, não um fixo', async () => {
      fetchMock.mockResolvedValue(cutout);

      await removeBackground(jpeg);
      await removeBackground(png);

      const mimes = await Promise.all(
        fetchMock.mock.calls.map(async ([, init]) => {
          const form = (init as RequestInit).body as FormData;
          return (form.get('file') as Blob).type;
        }),
      );
      expect(mimes).toEqual(['image/jpeg', 'image/png']);
    });

    it('não chuta um mime de imagem para bytes que não reconhece', async () => {
      fetchMock.mockResolvedValue(cutout);

      await removeBackground(Uint8Array.from([0x00, 0x01, 0x02]));

      const form = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData;
      expect((form.get('file') as Blob).type).toBe('application/octet-stream');
    });

    it('pede `b64_json` e autentica com o Bearer, num POST para o endpoint de removeBackground', async () => {
      fetchMock.mockResolvedValue(cutout);

      await removeBackground(jpeg);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://external.api.recraft.ai/v1/images/removeBackground');
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({ Authorization: 'Bearer chave-de-teste' });
      expect((init.body as FormData).get('response_format')).toBe('b64_json');
    });

    it('NÃO repete um 4xx — repetir "sem crédito" só queima chamada', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 402));

      await expect(removeBackground(jpeg, 4)).rejects.toThrow('falhou (402)');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('repete o 5xx intermitente com backoff crescente e acerta na tentativa seguinte', async () => {
      jest.useFakeTimers();
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 503))
        .mockResolvedValueOnce(jsonResponse({}, 500))
        .mockResolvedValueOnce(cutout);

      const pending = removeBackground(jpeg, 4);
      await jest.advanceTimersByTimeAsync(60_000);

      await expect(pending).resolves.toMatchObject({ mimeType: 'image/webp' });
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('desiste depois de esgotar as tentativas e reporta o último status', async () => {
      jest.useFakeTimers();
      fetchMock.mockResolvedValue(jsonResponse({}, 503));

      const pending = removeBackground(jpeg, 3);
      const assertion = expect(pending).rejects.toThrow('Recraft removeBackground falhou (503)');
      await jest.advanceTimersByTimeAsync(60_000);

      await assertion;
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('conta uma tentativa por chamada de rede — é o que alimenta o relatório de gasto', async () => {
      jest.useFakeTimers();
      const onAttempt = jest.fn();
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 503))
        .mockResolvedValueOnce(jsonResponse({}, 503))
        .mockResolvedValueOnce(cutout);

      const pending = removeBackground(jpeg, 4, onAttempt);
      await jest.advanceTimersByTimeAsync(60_000);
      await pending;

      expect(onAttempt).toHaveBeenCalledTimes(3);
    });

    it('repete quando o `fetch` REJEITA — conexão que cai é tão transitória quanto o 5xx', async () => {
      jest.useFakeTimers();
      fetchMock.mockRejectedValueOnce(networkFailure('read ECONNRESET')).mockResolvedValueOnce(cutout);

      const pending = removeBackground(jpeg, 4);

      await jest.advanceTimersByTimeAsync(1_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(60_000);
      await expect(pending).resolves.toMatchObject({ mimeType: 'image/webp' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('repete quando a resposta chega mas o CORPO é interrompido no meio', async () => {
      jest.useFakeTimers();
      fetchMock
        .mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new TypeError('terminated'); } } as unknown as Response)
        .mockResolvedValueOnce(cutout);

      const pending = removeBackground(jpeg, 4);
      await jest.advanceTimersByTimeAsync(60_000);

      await expect(pending).resolves.toMatchObject({ mimeType: 'image/webp' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('desiste depois de esgotar as tentativas em rejeição e reporta a causa da rede', async () => {
      jest.useFakeTimers();
      const onAttempt = jest.fn();
      fetchMock.mockRejectedValue(networkFailure('read ECONNRESET'));

      const pending = removeBackground(jpeg, 3, onAttempt);
      const assertion = expect(pending).rejects.toThrow('Recraft removeBackground falhou (fetch failed)');
      await jest.advanceTimersByTimeAsync(60_000);

      await assertion;
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(onAttempt).toHaveBeenCalledTimes(3);
    });

    it('preserva o erro de rede como `cause` — é ele, e não a mensagem, que diz O QUE caiu', async () => {
      jest.useFakeTimers();
      const causa = networkFailure('read ECONNRESET');
      fetchMock.mockRejectedValue(causa);

      const pending = removeBackground(jpeg, 2);
      const assertion = expect(pending).rejects.toMatchObject({ cause: causa });
      await jest.advanceTimersByTimeAsync(60_000);

      await assertion;
    });

    it('NÃO repete chave ausente — erro de configuração não vira 4 tentativas nem custo', async () => {
      delete process.env.RECRAFT_API_KEY;
      const onAttempt = jest.fn();

      await expect(removeBackground(jpeg, 4, onAttempt)).rejects.toThrow('[server] env ausente: RECRAFT_API_KEY');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(onAttempt).not.toHaveBeenCalled();
    });

    it('recusa uma resposta 200 que não traz imagem, sem repetir', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ image: {} }));

      await expect(removeBackground(jpeg, 4)).rejects.toThrow('não retornou imagem');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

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

    it('aborta uma tentativa pendurada no teto configurado, em vez de travar para sempre', async () => {
      jest.useFakeTimers();
      fetchMock = hangingFetch();
      global.fetch = fetchMock as unknown as typeof fetch;

      const pending = removeBackground(jpeg, 4, undefined, 1_000);
      const assertion = expect(pending).rejects.toThrow('This operation was aborted');

      await jest.advanceTimersByTimeAsync(1_000);

      await assertion;
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('NÃO faz o backoff de retry depois de um abort deliberado — critério 2 da #491', async () => {
      jest.useFakeTimers();
      fetchMock = hangingFetch();
      global.fetch = fetchMock as unknown as typeof fetch;

      const pending = removeBackground(jpeg, 4, undefined, 500);
      const assertion = expect(pending).rejects.toThrow('This operation was aborted');

      await jest.advanceTimersByTimeAsync(60_000);

      await assertion;
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('um cutout que responde ANTES do teto não é afetado por ele', async () => {
      jest.useFakeTimers();
      fetchMock.mockResolvedValue(cutout);

      await expect(removeBackground(jpeg, 4, undefined, 5)).resolves.toMatchObject({
        mimeType: 'image/webp',
      });
    });
  });
});
