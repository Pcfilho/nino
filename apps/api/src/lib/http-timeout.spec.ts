import { isDeliberateAbort, resolveGenerationHttpTimeoutMs, withNetworkTimeout } from './http-timeout';
import { DEFAULT_GENERATION_HTTP_TIMEOUT_MS } from '../config/env';

describe('resolveGenerationHttpTimeoutMs', () => {
  it('usa o default configurado quando o env está ausente', () => {
    expect(resolveGenerationHttpTimeoutMs(undefined)).toBe(DEFAULT_GENERATION_HTTP_TIMEOUT_MS);
  });

  it('honra um valor operacional do env', () => {
    expect(resolveGenerationHttpTimeoutMs('5000')).toBe(5000);
  });

  it('cai no default para um valor não-numérico ou não-positivo, em vez de virar NaN/0', () => {
    // Um `NaN`/`0` aqui viraria um `setTimeout` que dispara na hora (0) ou nunca dispara (NaN) —
    // os dois piores desfechos possíveis pra um teto de tempo.
    expect(resolveGenerationHttpTimeoutMs('não é número')).toBe(DEFAULT_GENERATION_HTTP_TIMEOUT_MS);
    expect(resolveGenerationHttpTimeoutMs('0')).toBe(DEFAULT_GENERATION_HTTP_TIMEOUT_MS);
    expect(resolveGenerationHttpTimeoutMs('-100')).toBe(DEFAULT_GENERATION_HTTP_TIMEOUT_MS);
  });
});

describe('withNetworkTimeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('aborta o signal quando o teto vence — e o abort é DELIBERADO (AbortError)', async () => {
    const { signal } = withNetworkTimeout(1_000);
    expect(signal.aborted).toBe(false);

    jest.advanceTimersByTime(1_000);

    expect(signal.aborted).toBe(true);
    expect(isDeliberateAbort(signal.reason)).toBe(true);
  });

  it('cancelar ANTES do teto vencer impede o abort — chamada que terminou a tempo não vira erro', () => {
    const { signal, cancel } = withNetworkTimeout(1_000);
    cancel();

    jest.advanceTimersByTime(1_000);

    expect(signal.aborted).toBe(false);
  });
});

describe('isDeliberateAbort', () => {
  it('reconhece o AbortError do nosso próprio AbortController', () => {
    const controller = new AbortController();
    controller.abort();
    expect(isDeliberateAbort(controller.signal.reason)).toBe(true);
  });

  it('NÃO reconhece `AbortSignal.timeout()` — ele aborta com TimeoutError, não AbortError', () => {
    // Documenta por que `withNetworkTimeout` usa `AbortController` manual em vez da API mais nova
    // (comentário em `http-timeout.ts`): se este teste um dia falhar porque o runtime mudou o nome,
    // o guard de retry da #491 (recraft.ts) silenciosamente pararia de distinguir "desistimos de
    // propósito" de "falha transitória", e voltaria a repetir o próprio teto.
    const err = new DOMException('timeout', 'TimeoutError');
    expect(isDeliberateAbort(err)).toBe(false);
  });

  it('NÃO reconhece um BodyTimeoutError/HeadersTimeoutError genérico do undici', () => {
    class BodyTimeoutError extends Error {
      constructor() {
        super('Body Timeout Error');
        this.name = 'BodyTimeoutError';
      }
    }
    expect(isDeliberateAbort(new BodyTimeoutError())).toBe(false);
  });

  it('NÃO reconhece um valor que não é Error', () => {
    expect(isDeliberateAbort('deu erro')).toBe(false);
    expect(isDeliberateAbort(undefined)).toBe(false);
  });
});
