import { fetchRecraftCredits, removeBackground } from './recraft';

/**
 * Cerca da #482: `recraft.ts` tinha 0% de cobertura — nenhum teste do repo sequer o carregava.
 *
 * Não é acidente: TODO consumidor o apaga com `jest.mock` (`pipeline.generator.spec.ts:17`,
 * `recraft-balance.service.spec.ts`). A suíte ficava verde justamente porque a fronteira paga
 * tinha sido removida de todos os testes — o padrão que `docs/agents/cercas-de-teste.md` descreve.
 *
 * O que se mocka aqui é a FRONTEIRA DE REDE (`global.fetch`), não o módulo sob teste. As asserções
 * são sobre o que o código envia (URL, método, Bearer, campos do FormData) e sobre como interpreta
 * a resposta (retry, decode, erro) — a lógica que decide gasto continua sendo a de verdade.
 */

const REAL_FETCH = global.fetch;

/**
 * A forma REAL com que o `fetch` do Node rejeita — medida, não suposta: qualquer falha de rede
 * (ECONNRESET, ENOTFOUND, ETIMEDOUT, TLS) chega como `TypeError: fetch failed` com o motivo em
 * `.cause`. Fabricar `new Error('ECONNRESET')` aqui deixaria a cerca verde contra um erro que a
 * produção nunca produz — exatamente o modo de falha que `docs/agents/cercas-de-teste.md` descreve.
 */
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
      // O modo de falha que importa: a Recraft responder OK com um corpo diferente do esperado.
      // Devolver `undefined` como saldo faria o monitor da #357 comparar `undefined` com o piso e
      // concluir, em silêncio, que está tudo bem.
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
      // Sem isto, os testes de mime, de `b64_json` e de retry ficam todos verdes com um bug que
      // mandasse o arquivo truncado — e a Recraft cobraria por recortar nada.
      fetchMock.mockResolvedValue(cutout);

      await removeBackground(jpeg);

      const form = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData;
      const sent = new Uint8Array(await (form.get('file') as Blob).arrayBuffer());
      expect(Array.from(sent)).toEqual(Array.from(jpeg));
    });

    it('envia o arquivo com o mime farejado dos bytes, não um fixo', async () => {
      // Nano Banana Pro devolve JPEG e o Flash devolve PNG. Mandar o content-type errado no
      // FormData é o tipo de coisa que a Recraft aceita e processa pior, sem erro nenhum.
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
      // Anunciar `image/jpeg` para bytes que não são JPEG é pior que não anunciar nada: a Recraft
      // decodificaria errado em vez de recusar.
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
      // O 402 da Recraft é a resposta de saldo esgotado. Retry aqui não conserta nada e gasta
      // tempo de request do tutor enquanto a geração já está condenada.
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
      // Um avanço único e generoso: casar o valor exato de cada backoff faria uma MUDANÇA de
      // backoff travar o teste até o timeout do jest, em vez de falhar com mensagem clara.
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
      // `onAttempt` é o contador do freio de custo (#399) e do spend report (#357). Se ele contasse
      // uma vez por invocação em vez de uma por tentativa, o relatório subestimaria o consumo
      // exatamente nos casos de retry, que é quando o gasto sobe.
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
      // #488: o retrato do Nano Banana Pro JÁ FOI PAGO quando o cutout roda. Antes deste conserto,
      // um ECONNRESET de meio segundo subia na primeira tentativa e descartava a geração inteira —
      // o único modo de falha transitória sem retry. Note que os 100% de branch da #482 não pegaram
      // isto: todos os testes simulavam RESPOSTA HTTP, nenhum simulava o `fetch` rejeitando.
      jest.useFakeTimers();
      fetchMock.mockRejectedValueOnce(networkFailure('read ECONNRESET')).mockResolvedValueOnce(cutout);

      const pending = removeBackground(jpeg, 4);

      // Acopla ao PISO do backoff de propósito (o teste do 5xx acima evita casar cada valor exato;
      // aqui um único piso é o que prova que existe espera). Se o retry viesse sem espera nenhuma,
      // já haveria 2 chamadas em 1s. Mudar o backoff para abaixo de 1s exige atualizar este número.
      await jest.advanceTimersByTimeAsync(1_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(60_000);
      await expect(pending).resolves.toMatchObject({ mimeType: 'image/webp' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('repete quando a resposta chega mas o CORPO é interrompido no meio', async () => {
      // O corpo é o WebP inteiro em base64 (centenas de KB) — a janela de rede mais longa da
      // chamada. O undici rejeita `res.json()` com `TypeError: terminated` quando o socket morre
      // durante o download. Tratar só a rejeição do `fetch` fecharia metade da porta.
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
      // Medido: o `fetch` do Node NUNCA rejeita com o código do erro na mensagem; é sempre
      // `TypeError: fetch failed`, e o detalhe (ECONNRESET, ENOTFOUND, ETIMEDOUT) mora em `.cause`.
      // Por isso a cerca que importa é esta: sem propagar `cause`, o log do Cloud Run diria só
      // "falhou (fetch failed)" — tão cego quanto o "falhou (0)" de antes do conserto.
      jest.useFakeTimers();
      const causa = networkFailure('read ECONNRESET');
      fetchMock.mockRejectedValue(causa);

      const pending = removeBackground(jpeg, 2);
      const assertion = expect(pending).rejects.toMatchObject({ cause: causa });
      await jest.advanceTimersByTimeAsync(60_000);

      await assertion;
    });

    it('NÃO repete chave ausente — erro de configuração não vira 4 tentativas nem custo', async () => {
      // `RECRAFT_API_KEY` é `optional()` no schema de env e vem do Secret Manager: uma referência
      // errada sobe o serviço normalmente e só estoura aqui. Se a leitura da env ficasse dentro do
      // laço, isto queimaria ~9s de worker num erro que nunca se resolve sozinho E contaria 4
      // tentativas no `onAttempt` — 4 cutouts de custo reportado para ZERO chamada de rede,
      // envenenando o spend report (#357) e o freio de custo (#399) com gasto inventado.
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

    // #491: as cercas abaixo NÃO mockam um `fetch` que resolve na hora — isso provaria só que o
    // código sabe interpretar um retorno rápido, que já era verdade antes da #491 existir. O ponto
    // da issue é o oposto: um socket que NUNCA ia resolver sozinho. O mock reproduz o contrato REAL
    // do `fetch` do Node com `signal` (nunca resolve por conta própria; só rejeita quando o signal
    // aborta) — o mesmo comportamento que `jest.advanceTimersByTimeAsync` explora abaixo.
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

      // `tries = 4` de propósito: se o guard do critério 2 falhasse e o abort caísse no `catch`
      // transitório, haveria retry — e um SEGUNDO `fetch` apareceria depois do próximo backoff.
      // A mensagem esperada é a do PRÓPRIO abort ("This operation was aborted"), NÃO o
      // "Recraft removeBackground falhou (...)" das tentativas esgotadas: o critério 2 pede que o
      // abort suba tal como é, sem passar pelo empacotamento de "esgotei as tentativas".
      const pending = removeBackground(jpeg, 4, undefined, 1_000);
      const assertion = expect(pending).rejects.toThrow('This operation was aborted');

      await jest.advanceTimersByTimeAsync(1_000);

      await assertion;
      // A prova do critério 3 da #491: sobe na PRIMEIRA tentativa. Se o abort fosse tratado como
      // transitório, o próximo backoff (1500ms) e uma segunda chamada apareceriam aqui.
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('NÃO faz o backoff de retry depois de um abort deliberado — critério 2 da #491', async () => {
      // Mesmo cenário do teste acima, mas a prova é NEGATIVA: adianta o relógio bem além do backoff
      // (60s) e confirma que nenhuma segunda chamada nasceu no caminho.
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
